"""Authenticated announcement wall, with audience checks on posts and attachments."""
import os
import io
import secrets
import uuid
from datetime import datetime
from flask import Blueprint, abort, current_app, jsonify, request, send_from_directory, session
from flask_login import current_user, login_required
from PIL import Image, UnidentifiedImageError
from models import db, Announcement, AnnouncementRead, User, PegGroup, Participation, Course
from courses import full_admin, leader_groups, csrf_token

announcement_api = Blueprint('announcements', __name__)


def authorize_write():
    if not secrets.compare_digest(str(request.headers.get('X-CSRF-Token','')), str(session.get('course_csrf') or secrets.token_urlsafe(32))):
        abort(403)


def visible(post):
    if full_admin(): return True
    if post.audience == 'all': return True
    membership = db.session.get(Participation, current_user.id)
    groups = set(leader_groups())
    if membership and membership.mode == 'course' and membership.group_id:
        groups.add(membership.group_id)
    return bool(groups.intersection(post.group_ids or []))


def manageable(post):
    return full_admin() or (post.author_id == current_user.id and post.audience == 'pegs'
                            and bool(post.group_ids) and set(post.group_ids).issubset(leader_groups()))


def attachment_folder():
    return os.path.join(current_app.instance_path, 'announcement-posters')


@announcement_api.get('/api/announcements')
@login_required
def list_announcements():
    admin = full_admin()
    groups = PegGroup.query.order_by(PegGroup.name).all() if admin else PegGroup.query.filter(PegGroup.id.in_(leader_groups())).all()
    reads = {r.announcement_id for r in AnnouncementRead.query.filter_by(user_id=current_user.id).all()}
    posts = [p for p in Announcement.query.order_by(Announcement.id.desc()).all() if (manageable(p) if p.archived else visible(p))]
    courses = {c.id:c.cohort for c in Course.query.all()}
    group_names = {g.id: f'{g.name} · {courses.get(g.course_id, "")}' for g in PegGroup.query.all()}
    result = []
    for p in posts:
        author = db.session.get(User,p.author_id)
        result.append(dict(id=p.id,title=p.title,body=p.body,audience=p.audience,
            groups=[group_names.get(g,'PEG') for g in p.group_ids],author=author.name or 'Course team',
            createdAt=p.created_at,archived=p.archived,unread=not p.archived and p.id not in reads,canManage=manageable(p),
            posterUrl=f'/api/announcements/{p.id}/poster' if p.poster else None))
    response = jsonify(posts=[p for p in result if not p['archived']],archivedPosts=[p for p in result if p['archived']],unread=sum(p['unread'] for p in result),canPublish=admin or bool(groups),
        canPublishAll=admin,csrf=csrf_token(),groups=[dict(id=g.id,name=g.name,cohort=courses.get(g.course_id,'')) for g in groups])
    response.headers['Cache-Control']='private, no-store'
    return response


@announcement_api.post('/api/announcements')
@login_required
def create_announcement():
    authorize_write()
    if not (full_admin() or leader_groups()): abort(403)
    if request.content_length and request.content_length > 5*1024*1024:
        return jsonify(error='Poster must be smaller than 4 MB.'),413
    title=request.form.get('title','').strip()
    body=request.form.get('body','').strip()
    audience=request.form.get('audience','')
    if not title or len(title)>160 or not body or len(body)>6000:
        return jsonify(error='Enter a title (up to 160 characters) and message (up to 6,000 characters).'),400
    try: targets=sorted({int(value) for value in request.form.getlist('groups')})
    except ValueError: return jsonify(error='Select valid PEGs.'),400
    if audience not in {'all','pegs'}: abort(400)
    if audience=='all':
        if not full_admin(): abort(403)
        targets=[]
    else:
        existing={g.id for g in PegGroup.query.filter(PegGroup.id.in_(targets)).all()}
        if not targets or existing!=set(targets): return jsonify(error='Choose at least one PEG.'),400
        if not full_admin() and not set(targets).issubset(leader_groups()): abort(403)
    upload=request.files.get('poster')
    filename=None
    raw=None
    if upload and upload.filename:
        raw=upload.read(4*1024*1024+1)
        if len(raw)>4*1024*1024: return jsonify(error='Poster must be smaller than 4 MB.'),413
        try:
            with Image.open(io.BytesIO(raw)) as image:
                suffix={'PNG':'png','JPEG':'jpg','WEBP':'webp'}.get(image.format)
                if not suffix or image.width*image.height>16_000_000:
                    return jsonify(error='Use a PNG, JPEG or WebP poster up to 16 megapixels.'),400
                image.verify()
        except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError):
            return jsonify(error='This image is invalid. Use a PNG, JPEG or WebP poster.'),400
        filename=f'{uuid.uuid4().hex}.{suffix}'
    post=Announcement(author_id=current_user.id,title=title,body=body,audience=audience,group_ids=targets,poster=filename,created_at=datetime.utcnow().isoformat())
    try:
        if raw:
            os.makedirs(attachment_folder(),exist_ok=True)
            with open(os.path.join(attachment_folder(),filename),'wb') as output: output.write(raw)
        db.session.add(post);db.session.commit()
    except Exception:
        db.session.rollback()
        if filename:
            path=os.path.join(attachment_folder(),filename)
            if os.path.exists(path): os.unlink(path)
        raise
    return jsonify(id=post.id),201


@announcement_api.get('/api/announcements/<int:post_id>/poster')
@login_required
def announcement_poster(post_id):
    post=db.get_or_404(Announcement,post_id)
    if not visible(post) or (post.archived and not manageable(post)): abort(404)
    if not post.poster: abort(404)
    response=send_from_directory(attachment_folder(),post.poster)
    response.headers['Cache-Control']='private, no-store'
    response.headers['X-Content-Type-Options']='nosniff'
    return response


@announcement_api.post('/api/announcements/read')
@login_required
def read_announcements():
    authorize_write()
    data=request.get_json(silent=True) or {}
    ids=data.get('ids',[])
    if not isinstance(ids,list) or len(ids)>500: abort(400)
    for post in Announcement.query.filter(Announcement.id.in_([i for i in ids if isinstance(i,int)]),Announcement.archived==False).all():
        if visible(post) and not db.session.get(AnnouncementRead,(current_user.id,post.id)):
            db.session.add(AnnouncementRead(user_id=current_user.id,announcement_id=post.id,read_at=datetime.utcnow().isoformat()))
    db.session.commit()
    return jsonify(ok=True)


@announcement_api.post('/api/announcements/<int:post_id>/archive')
@login_required
def archive_announcement(post_id):
    authorize_write()
    post=db.get_or_404(Announcement,post_id)
    if not manageable(post): abort(403)
    post.archived=True;db.session.commit()
    return jsonify(ok=True)


@announcement_api.post('/api/announcements/<int:post_id>/restore')
@login_required
def restore_announcement(post_id):
    authorize_write()
    post=db.get_or_404(Announcement,post_id)
    if not manageable(post): abort(403)
    post.archived=False
    db.session.commit()
    return jsonify(ok=True)
