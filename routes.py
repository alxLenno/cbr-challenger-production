import copy
import json
import os
import uuid
from datetime import date, datetime, timedelta
from flask import Blueprint, jsonify, request, send_from_directory
from werkzeug.utils import secure_filename
from flask_login import current_user, login_required
from models import db, CardState, Weakness, DailyLog, WeekLog, ArchivedCard, SessionEvaluation, Participation, OverallAdmin

ADMIN_EMAILS = []  # Populated lazily — env may not be loaded at import time

VIDEO_UPLOAD_FOLDER = os.path.join(os.path.dirname(__file__), 'static', 'videos')
ALLOWED_VIDEO_EXTENSIONS = {'mp4', 'webm', 'mov', 'avi', 'mkv', 'ogv'}
os.makedirs(VIDEO_UPLOAD_FOLDER, exist_ok=True)

PDF_UPLOAD_FOLDER = os.path.join(os.path.dirname(__file__), 'static', 'pdfs')
ALLOWED_PDF_EXTENSIONS = {'pdf', 'doc', 'docx', 'txt', 'zip'}
os.makedirs(PDF_UPLOAD_FOLDER, exist_ok=True)

def configured_admin_emails():
    return {e.strip().casefold() for e in os.environ.get('ADMIN_EMAILS', '').split(',') if e.strip()}


def is_admin_user():
    if not current_user.is_authenticated:
        return False
    return (current_user.email.casefold() in configured_admin_emails()
            or db.session.get(OverallAdmin, current_user.id) is not None)


def allowed_video(filename):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_VIDEO_EXTENSIONS

api_bp = Blueprint('api', __name__)

@api_bp.route('/state', methods=['GET'])
@login_required
def get_state():
    from courses import participation_data
    card_state = CardState.query.filter_by(user_id=current_user.id).order_by(CardState.id.desc()).first()
    
    if not card_state:
        return jsonify({
            "status": "no_active_card",
            "participation": participation_data(),
            "participationMode": participation_data()["mode"],
            "courseId": participation_data()["courseId"],
            "username": current_user.name or current_user.email,
            "email": current_user.email,
            "isAdmin": is_admin_user(),
            "profilePic": current_user.profile_pic or ""
        }), 404

    state = {
        "participation": participation_data(),
        "courseId": card_state.course_id,
        "participationMode": participation_data()["mode"],
        "username": current_user.name or current_user.email,
        "email": current_user.email,
        "isAdmin": is_admin_user(),
        "profilePic": current_user.profile_pic or "",
        "contact": card_state.contact or "",
        "church": card_state.church or "",
        "peg": card_state.peg or "",
        "cohort": card_state.cohort or "",
        "currentCardId": card_state.current_card_id,
        "activeInstanceId": card_state.active_instance_id,
        "round": card_state.round or 1,
        "commencingDate": card_state.commencing_date,
        "theme": card_state.theme,
        "weaknesses": [
            {"name": w.name, "action": w.action} for w in card_state.weaknesses
        ],
        "days": [],
        "weeks": [],
        "savedCards": []
    }
    
    for d in card_state.days:
        state["days"].append({
            "dayNumber": d.day_number,
            "wakingTime": d.waking_time,
            "bibleBook": d.bible_book,
            "startChapter": d.start_chapter,
            "endChapter": d.end_chapter,
            "readingPassages": d.reading_passages or [],
            "morningChapters": d.morning_chapters,
            "laterChapters": d.later_chapters,
            "recitedMemory": d.recited_memory,
            "fidJournaling": d.fid_journaling,
            "prayer10mins": d.prayer_10mins,
            "dataValidity": d.data_validity,
            "fidFocus": d.fid_focus,
            "fidInsight": d.fid_insight,
            "fidDoing": d.fid_doing,
            "scriptureMemorized": d.scripture_memorized,
            "prayerTopic": d.prayer_topic,
            "cbId": d.cb_id,
            "cbSolution": d.cb_solution,
            "cbScripture": d.cb_scripture,
            "cbResolved": d.cb_resolved,
            "logTimestamp": d.log_timestamp,
            "studyMethod": d.study_method,
            "difDiscovery": d.dif_discovery,
            "difInsight": d.dif_insight,
            "difFruit": d.dif_fruit,
            "journalNotes": d.journal_notes,
            "openObservation": d.open_observation,
            "openPrinciples": d.open_principles,
            "openExperience": d.open_experience,
            "openNeed": d.open_need,
            "personsPersonal": d.persons_personal,
            "personsEnglish": d.persons_english,
            "personsReferences": d.persons_references,
            "personsSatan": d.persons_satan,
            "personsObedience": d.persons_obedience,
            "personsNote": d.persons_note,
            "personsStirring": d.persons_stirring
        })
    state["days"].sort(key=lambda x: x["dayNumber"])
    
    for w in card_state.weeks:
        state["weeks"].append({
            "weekNumber": w.week_number,
            "sharedFid": w.shared_fid
        })
    state["weeks"].sort(key=lambda x: x["weekNumber"])
    from card_numbering import requested_card_label
    display_number = requested_card_label(current_user, card_state.commencing_date, card_state.round)
    if display_number:
        state['displayCardNumber'] = display_number
        state['evaluationSessionStart'] = 2
    
    archives = ArchivedCard.query.filter_by(user_id=current_user.id).order_by(ArchivedCard.id.desc()).all()
    for arch in archives:
        snap = dict(arch.snapshot_data or {})
        c_id = snap.get("currentCardId") or snap.get("cardId") or arch.card_id or 1
        if "currentCardId" not in snap:
            snap["currentCardId"] = c_id
        inst_id = arch.instance_id or snap.get("instanceId") or f"card_{c_id}_{arch.id}"
        snap["instanceId"] = inst_id
        snap["round"] = arch.round or snap.get("round") or 1
        label = requested_card_label(current_user, arch.commencing_date, arch.round)
        if label: snap['displayCardNumber'] = label
        state["savedCards"].append(snap)
    if any(card.get('displayCardNumber') for card in state['savedCards']) and (card_state.round or 1) == 1:
        state['evaluationSessionStart'] = 2
    return jsonify(state)

@api_bp.route('/save_state', methods=['POST'])
@login_required
def save_state():
    data = request.get_json(silent=True) or {}
    
    card_state = CardState.query.filter_by(user_id=current_user.id).order_by(CardState.id.desc()).first()
    if not card_state:
        card_state = CardState(user_id=current_user.id)
        db.session.add(card_state)
    
    requested_instance = data.get('activeInstanceId') or card_state.active_instance_id
    with db.session.no_autoflush:
        saved_instance = ArchivedCard.query.filter_by(instance_id=requested_instance).first() if requested_instance else None
    if saved_instance and (saved_instance.user_id != current_user.id or int(saved_instance.card_id) != int(data.get('currentCardId', 1))):
        return jsonify(error='Card identity does not match its saved record. Refresh before saving.'), 409
    if data.get("username"):
        current_user.name = data.get("username")
    card_state.current_card_id = data.get("currentCardId", 1)
    card_state.active_instance_id = (
        data.get("activeInstanceId")
        or card_state.active_instance_id
        or f"user_{current_user.id}_card_{data.get('currentCardId', 1)}_{uuid.uuid4().hex}"
    )
    card_state.round = data.get("round") or card_state.round or 1
    card_state.commencing_date = data.get("commencingDate")
    card_state.theme = data.get("theme", "dark")
    card_state.contact = data.get("contact", "")
    card_state.church = data.get("church", "")
    card_state.peg = data.get("peg", "")
    card_state.cohort = data.get("cohort", "")
    # Enrollment is changed only by the participation endpoint, never by a stale card save.
    from courses import participation_data
    participation = db.session.get(Participation, current_user.id)
    if participation:
        membership = participation_data()
        card_state.course_id = membership['courseId'] if membership['mode']=='course' else None
        card_state.cohort = membership['cohort']
        card_state.peg = membership['peg']

    # New card states need an id before their related day/week rows are created.
    db.session.flush()

    # Validity is automatic for trainees and manually reviewable by admins.
    # Preserve earlier valid days when a trainee later edits other fields.
    existing_validity = {
        day.day_number: bool(day.data_validity) for day in card_state.days
    }
    admin_user = is_admin_user()
    server_today = date.today()

    def resolve_data_validity(day_data):
        if admin_user:
            return bool(day_data.get("dataValidity", False))

        try:
            day_number = int(day_data.get("dayNumber"))
        except (TypeError, ValueError):
            return False

        if existing_validity.get(day_number, False):
            return True

        try:
            start_date = date.fromisoformat(card_state.commencing_date)
            scheduled_date = start_date + timedelta(days=day_number - 1)
            return scheduled_date == server_today
        except (TypeError, ValueError):
            return False
    
    Weakness.query.filter_by(card_state_id=card_state.id).delete()
    for w_data in data.get("weaknesses", []):
        w = Weakness(card_state_id=card_state.id, name=w_data.get("name"), action=w_data.get("action"))
        db.session.add(w)
        
    WeekLog.query.filter_by(card_state_id=card_state.id).delete()
    for w_data in data.get("weeks", []):
        w = WeekLog(card_state_id=card_state.id, week_number=w_data.get("weekNumber"), shared_fid=w_data.get("sharedFid"))
        db.session.add(w)
        
    DailyLog.query.filter_by(card_state_id=card_state.id).delete()
    for d_data in data.get("days", []):
        d = DailyLog(
            card_state_id=card_state.id,
            day_number=d_data.get("dayNumber"),
            waking_time=d_data.get("wakingTime"),
            bible_book=d_data.get("bibleBook"),
            start_chapter=d_data.get("startChapter", 0),
            end_chapter=d_data.get("endChapter", 0),
            reading_passages=d_data.get("readingPassages") or [],
            morning_chapters=d_data.get("morningChapters", 0),
            later_chapters=d_data.get("laterChapters", 0),
            recited_memory=d_data.get("recitedMemory", False),
            fid_journaling=d_data.get("fidJournaling", False),
            prayer_10mins=d_data.get("prayer10mins", False),
            data_validity=resolve_data_validity(d_data),
            fid_focus=d_data.get("fidFocus"),
            fid_insight=d_data.get("fidInsight"),
            fid_doing=d_data.get("fidDoing"),
            scripture_memorized=d_data.get("scriptureMemorized"),
            prayer_topic=d_data.get("prayerTopic"),
            cb_id=str(d_data.get("cbId", "")),
            cb_solution=d_data.get("cbSolution"),
            cb_scripture=d_data.get("cbScripture"),
            cb_resolved=d_data.get("cbResolved", False),
            log_timestamp=d_data.get("logTimestamp"),
            study_method=d_data.get("studyMethod", "FID"),
            dif_discovery=d_data.get("difDiscovery"),
            dif_insight=d_data.get("difInsight"),
            dif_fruit=d_data.get("difFruit"),
            journal_notes=d_data.get("journalNotes"),
            open_observation=d_data.get("openObservation"),
            open_principles=d_data.get("openPrinciples"),
            open_experience=d_data.get("openExperience"),
            open_need=d_data.get("openNeed"),
            persons_personal=d_data.get("personsPersonal"),
            persons_english=d_data.get("personsEnglish"),
            persons_references=d_data.get("personsReferences"),
            persons_satan=d_data.get("personsSatan"),
            persons_obedience=d_data.get("personsObedience"),
            persons_note=d_data.get("personsNote"),
            persons_stirring=d_data.get("personsStirring")
        )
        db.session.add(d)

    # Every successful state save also updates a durable snapshot for this exact
    # card instance, including partly filled cards with no scoreable reading yet.
    instance_id = card_state.active_instance_id
    matching_snapshot = next(
        (
            saved for saved in data.get("savedCards", [])
            if saved.get("instanceId") == instance_id
        ),
        None,
    )
    source = matching_snapshot or data
    snapshot_fields = (
        "currentCardId", "cardId", "commencingDate", "username", "contact",
        "church", "peg", "cohort", "weaknesses", "days", "weeks", "theme",
        "totalScore", "totalLaxity", "savedAt", "round",
    )
    snapshot = {
        key: copy.deepcopy(source.get(key))
        for key in snapshot_fields
        if key in source
    }
    snapshot["instanceId"] = instance_id
    snapshot["currentCardId"] = card_state.current_card_id
    snapshot["cardId"] = card_state.current_card_id
    snapshot["commencingDate"] = card_state.commencing_date
    snapshot["savedAt"] = snapshot.get("savedAt") or datetime.utcnow().isoformat()
    snapshot["totalScore"] = snapshot.get("totalScore") or 0
    snapshot["totalLaxity"] = snapshot.get("totalLaxity") or 0
    snapshot["round"] = snapshot.get("round") or card_state.round or 1
    from card_numbering import requested_card_label
    label=requested_card_label(current_user,card_state.commencing_date,card_state.round)
    if label: snapshot['displayCardNumber']=label
    snapshot["courseId"] = card_state.course_id
    snapshot["participationMode"] = participation_data()["mode"]
    snapshot["cohort"] = card_state.cohort
    snapshot["peg"] = card_state.peg

    archived_card = ArchivedCard.query.filter_by(
        user_id=current_user.id,
        instance_id=instance_id,
    ).first()
    if archived_card:
        if (archived_card.snapshot_data or {}).get('displayCardNumber'):
            snapshot['displayCardNumber'] = archived_card.snapshot_data['displayCardNumber']
        archived_card.card_id = card_state.current_card_id
        archived_card.round = snapshot["round"]
        archived_card.commencing_date = card_state.commencing_date
        archived_card.total_score = snapshot["totalScore"]
        archived_card.total_laxity = snapshot["totalLaxity"]
        archived_card.saved_at = snapshot["savedAt"]
        archived_card.snapshot_data = snapshot
    else:
        db.session.add(ArchivedCard(
            user_id=current_user.id,
            instance_id=instance_id,
            card_id=card_state.current_card_id,
            round=snapshot["round"],
            commencing_date=card_state.commencing_date,
            total_score=snapshot["totalScore"],
            total_laxity=snapshot["totalLaxity"],
            saved_at=snapshot["savedAt"],
            snapshot_data=snapshot,
        ))
        
    db.session.commit()
    return jsonify({"status": "success"})

@api_bp.route('/archive', methods=['POST'])
@login_required
def archive_card():
    data = request.json
    c_id = data.get("currentCardId") or data.get("cardId")
    round_num = data.get("round") or 1
    inst_id = data.get("instanceId") or (f"card_{c_id}_{data.get('commencingDate', '')}" if c_id else "archive_1")
    if not inst_id:
        return jsonify(error='A permanent card instance ID is required. Refresh before saving.'), 400
    owner = ArchivedCard.query.filter_by(instance_id=inst_id).first()
    if owner and owner.user_id != current_user.id:
        return jsonify(error='This card instance is unavailable.'), 409
    if owner and int(owner.card_id) != int(c_id or 0):
        return jsonify(error='Card identity does not match its saved reading level. Refresh before saving.'), 409
    data["instanceId"] = inst_id
    if c_id:
        data["currentCardId"] = c_id
        data["cardId"] = c_id
    data["round"] = round_num

    existing = ArchivedCard.query.filter_by(user_id=current_user.id, instance_id=inst_id).first() if inst_id else None
    board = CardState.query.filter_by(user_id=current_user.id).order_by(CardState.id.desc()).first()
    data['courseId'] = (existing.snapshot_data or {}).get('courseId') if existing else (board.course_id if board else None)
    if existing:
        if (existing.snapshot_data or {}).get('displayCardNumber'):
            data['displayCardNumber'] = existing.snapshot_data['displayCardNumber']
        existing.instance_id = inst_id
        existing.round = round_num
        existing.commencing_date = data.get("commencingDate")
        existing.total_score = data.get("totalScore")
        existing.total_laxity = data.get("totalLaxity")
        existing.saved_at = data.get("savedAt")
        existing.snapshot_data = data
    else:
        arch = ArchivedCard(
            user_id=current_user.id,
            instance_id=inst_id,
            card_id=c_id,
            round=round_num,
            commencing_date=data.get("commencingDate"),
            total_score=data.get("totalScore"),
            total_laxity=data.get("totalLaxity"),
            saved_at=data.get("savedAt"),
            snapshot_data=data
        )
        db.session.add(arch)
    try:
        db.session.commit()
    except Exception as e:
        db.session.rollback()
        # Handle race condition where another request just inserted this archive
        existing = ArchivedCard.query.filter_by(user_id=current_user.id, instance_id=inst_id).first()
        if existing:
            existing.instance_id = inst_id
            existing.round = round_num
            existing.commencing_date = data.get("commencingDate")
            existing.total_score = data.get("totalScore")
            existing.total_laxity = data.get("totalLaxity")
            existing.saved_at = data.get("savedAt")
            existing.snapshot_data = data
            db.session.commit()
        else:
            raise e
    return jsonify({"status": "success"})

@api_bp.route('/archive/<instance_id>', methods=['DELETE'])
@login_required
def delete_archived_card(instance_id):
    ArchivedCard.query.filter_by(user_id=current_user.id, instance_id=instance_id).delete()
    db.session.commit()
    return jsonify({"status": "success"})

@api_bp.route('/leaderboard', methods=['GET'])
@login_required
def get_leaderboard():
    from models import User, ArchivedCard
    
    # Target configurations based on card ID
    CARD_TARGETS = {
        1: {"chapters": 1, "ert": 5.75},   # 05:45 = 5.75
        2: {"chapters": 2, "ert": 5.5},    # 05:30 = 5.5
        3: {"chapters": 3, "ert": 5.25},   # 05:15 = 5.25
        4: {"chapters": 4, "ert": 5.0},    # 05:00 = 5.0
        5: {"chapters": 5, "ert": 4.75},   # 04:45 = 4.75
        6: {"chapters": 6, "ert": 4.5},    # 04:30 = 4.5
        7: {"chapters": 6, "ert": 4.5},
        8: {"chapters": 7, "ert": 4.25},   # 04:15 = 4.25
    }
    
    def time_to_decimal(t_str):
        if not t_str: return None
        parts = t_str.split(':')
        if len(parts) < 2: return None
        try:
            return int(parts[0]) + (int(parts[1]) / 60.0)
        except:
            return None
            
    # Personal progress is private. PEG leaders never gain a global leaderboard.
    from courses import full_admin, leader_groups
    p = db.session.get(Participation, current_user.id)
    if full_admin():
        scope = 'courses'
        ids = db.session.query(Participation.user_id).filter_by(mode='course')
    elif leader_groups():
        scope = 'peg'
        ids = db.session.query(Participation.user_id).filter(Participation.mode=='course', Participation.group_id.in_(leader_groups()))
    elif p and p.mode=='course' and p.group_id:
        scope = 'peg'
        ids = db.session.query(Participation.user_id).filter_by(mode='course',group_id=p.group_id)
    else:
        scope = 'awaiting-peg' if p and p.mode=='course' else 'personal'
        ids = [current_user.id]
    users = User.query.filter(User.id.in_(ids)).all()
    leaderboard = []
    
    for u in users:
        c_state = CardState.query.filter_by(user_id=u.id).order_by(CardState.id.desc()).first()
        evaluations = SessionEvaluation.query.filter_by(user_id=u.id).all()
        membership = db.session.get(Participation, u.id)
        course_id = membership.course_id if membership and membership.mode == 'course' else None
        if scope != 'personal' and (not course_id or not c_state or c_state.course_id != course_id):
            c_state = None
            evaluations = []
        def evaluation_points(e):
            diligence = sum(10 for n in range(1, 7) if getattr(e, f'diligence_{n}'))
            bonus = sum(50 for n in range(7, 13) if getattr(e, f'bonus_{n}')) if e.session_number == 7 else 0
            return diligence + bonus
        evaluation_total = sum(evaluation_points(e) for e in evaluations)
        # 1. Archived scores (for Cumulative)
        archived = ArchivedCard.query.filter_by(user_id=u.id).all()
        from admin_progress import course_archive_visible, member_report
        if scope != 'personal':
            archived = [a for a in archived if course_archive_visible(a, course_id)]
        report_total = member_report(u, c_state, archived, evaluations)['member']['totalPoints']
        # Saving the active card also creates an archive snapshot. Count it only
        # through the live logs below, not again through that snapshot.
        if c_state:
            archived = [a for a in archived if a.instance_id != c_state.active_instance_id]
        archived_score = sum(a.total_score for a in archived if a.total_score)
        archived_laxity = sum(a.total_laxity for a in archived if a.total_laxity)
        
        # The latest board above is already scoped to the member's current course.
        if not c_state:
            leaderboard.append({
                "id": u.id,
                "name": u.name or u.email.split('@')[0],
                "avatar": u.profile_pic,
                "cardLevel": 1,
                "cumulative_points": report_total, "cumulative_laxity": archived_laxity,
                "session_points": 0, "session_laxity": 0,
                "weekly_points": 0, "weekly_laxity": 0,
                "daily_points": 0, "daily_laxity": 0
            })
            continue
        
        c_id = c_state.current_card_id or 1
        targets = CARD_TARGETS.get(c_id, CARD_TARGETS[8] if c_id > 8 else CARD_TARGETS[1])
        target_chap = targets["chapters"]
        target_ert = targets["ert"]
        
        session_score = 0
        session_laxity = 0
        weekly_score = 0
        weekly_laxity = 0
        daily_score = 0
        daily_laxity = 0
        
        weeks_map = {w.week_number: w.shared_fid for w in c_state.weeks}
        days = sorted(c_state.days, key=lambda d: d.day_number)
        
        redeemed_cb_ids = set()
        max_week = 4
            
        try:
            today_number = (date.today() - date.fromisoformat(c_state.commencing_date)).days + 1
        except (TypeError, ValueError):
            today_number = 0
        current_week = (today_number - 1) // 7 + 1 if 1 <= today_number <= 28 else 0
            
        for w in range(max_week):
            week_idx = w + 1
            start_idx = w * 7
            week_days = [d for d in days if start_idx < d.day_number <= start_idx + 7]
            
            p_count = 0
            c_count = 0
            pr_count = 0
            sm_count = 0
            m_count = 0
            
            for d in week_days:
                d_chap = (d.morning_chapters or 0) + (d.later_chapters or 0)
                d_ert = time_to_decimal(d.waking_time)
                
                chap_met = d_chap >= target_chap
                if not chap_met and d.cb_id and d.cb_resolved:
                    if d.cb_id not in redeemed_cb_ids:
                        chap_met = True
                        redeemed_cb_ids.add(d.cb_id)
                        
                c_met = (d_ert is not None and d_ert <= target_ert)
                pr_met = bool(d.prayer_10mins)
                sm_met = bool(d.recited_memory)
                m_met = bool(d.fid_journaling)
                
                if chap_met: p_count += 1
                if c_met: c_count += 1
                if pr_met: pr_count += 1
                if sm_met: sm_count += 1
                if m_met: m_count += 1
                
                # Daily score
                if d.day_number == today_number:
                    daily_score = int(chap_met) + int(c_met) + int(pr_met) + int(sm_met) + int(m_met)
                    daily_laxity = 5 - daily_score
                
            w_score = 0
            if p_count == 7: w_score += 3
            if c_count == 7: w_score += 2
            if pr_count == 7: w_score += 2
            if sm_count == 7: w_score += 1
            if m_count == 7: w_score += 1
            if weeks_map.get(week_idx): w_score += 1
            
            session_score += w_score
            session_laxity += (10 - w_score)
            
            # Weekly score (use latest week)
            if week_idx == current_week:
                weekly_score = p_count + c_count + pr_count + sm_count + m_count
                weekly_laxity = 35 - weekly_score
                
        cumulative_score = archived_score + session_score + evaluation_total
        cumulative_laxity = archived_laxity + session_laxity
        session_score += sum(evaluation_points(e) for e in evaluations if e.session_number == c_id - 1)
            
        leaderboard.append({
            "id": u.id,
            "name": u.name or u.email.split('@')[0],
            "avatar": u.profile_pic,
            "cardLevel": c_id,
            "cumulative_points": report_total,
            "cumulative_laxity": cumulative_laxity,
            "session_points": session_score,
            "session_laxity": session_laxity,
            "weekly_points": weekly_score,
            "weekly_laxity": weekly_laxity,
            "daily_points": daily_score,
            "daily_laxity": daily_laxity
        })
        
    contexts = {
        'courses': dict(title='Course rankings', description='Registered course members only. Personal participants are excluded.',
            emptyTitle='No course members yet', emptyMessage='Existing accounts start in Personal mode. Members appear here after choosing Course in Profile & Settings. Their saved reading progress is retained.', action='manage'),
        'peg': dict(title='Your PEG rankings', description='Compare progress with current members of your PEG only.',
            emptyTitle='No PEG members to show', emptyMessage='Your PEG membership may have changed. Refresh your profile or contact your course admin.', action='profile'),
        'personal': dict(title='Your personal progress', description='Personal mode shows your own totals. Join a course and PEG to compare progress with a group.',
            emptyTitle='No personal record yet', emptyMessage='Log your reading to start tracking your progress.', action='profile'),
        'awaiting-peg': dict(title='Awaiting PEG placement', description='Only your own course totals are shown until you are assigned to a PEG.',
            emptyTitle='Waiting for PEG placement', emptyMessage='Your course registration is saved. A course admin can assign your PEG.', action='profile'),
    }
    response = jsonify(leaderboard=leaderboard, context=dict(scope=scope, **contexts[scope]))
    response.headers['Cache-Control'] = 'private, no-store'
    return response


# ─── SESSION EVALUATION ROUTES ─────────────────────────────────────────────

@api_bp.route('/session_eval', methods=['GET'])
@login_required
def get_session_evals():
    """Return all session evaluations for the current user."""
    evals = SessionEvaluation.query.filter_by(user_id=current_user.id).all()
    result = {}
    for e in evals:
        diligence_score = sum([
            10 if e.diligence_1 else 0,
            10 if e.diligence_2 else 0,
            10 if e.diligence_3 else 0,
            10 if e.diligence_4 else 0,
            10 if e.diligence_5 else 0,
            10 if e.diligence_6 else 0,
        ])
        bonus_score = sum([
            50 if e.bonus_7  else 0,
            50 if e.bonus_8  else 0,
            50 if e.bonus_9  else 0,
            50 if e.bonus_10 else 0,
            50 if e.bonus_11 else 0,
            50 if e.bonus_12 else 0,
        ])
        result[e.session_number] = {
            "sessionNumber": e.session_number,
            "diligence": {
                "1": e.diligence_1, "2": e.diligence_2, "3": e.diligence_3,
                "4": e.diligence_4, "5": e.diligence_5, "6": e.diligence_6
            },
            "growthPoints": e.growth_points,
            "bonus": {
                "7": e.bonus_7,  "8": e.bonus_8,  "9": e.bonus_9,
                "10": e.bonus_10, "11": e.bonus_11, "12": e.bonus_12
            },
            "diligenceScore": diligence_score,
            "bonusScore": bonus_score,
            "totalPoints": diligence_score + e.growth_points + bonus_score,
            "submittedAt": e.submitted_at
        }
    return jsonify({"sessions": result})


@api_bp.route('/session_eval', methods=['POST'])
@login_required
def save_session_eval():
    """Save or update a session evaluation."""
    data = request.json
    session_num = data.get('sessionNumber')
    if not session_num or not (1 <= session_num <= 7):
        return jsonify({"error": "Invalid session number"}), 400

    ev = SessionEvaluation.query.filter_by(
        user_id=current_user.id, session_number=session_num
    ).first()

    if not ev:
        ev = SessionEvaluation(user_id=current_user.id, session_number=session_num)
        db.session.add(ev)

    d = data.get('diligence', {})
    ev.diligence_1 = bool(d.get('1', False))
    ev.diligence_2 = bool(d.get('2', False))
    ev.diligence_3 = bool(d.get('3', False))
    ev.diligence_4 = bool(d.get('4', False))
    ev.diligence_5 = bool(d.get('5', False))
    ev.diligence_6 = bool(d.get('6', False))

    ev.growth_points = int(data.get('growthPoints', 0))

    b = data.get('bonus', {})
    ev.bonus_7  = bool(b.get('7',  False))
    ev.bonus_8  = bool(b.get('8',  False))
    ev.bonus_9  = bool(b.get('9',  False))
    ev.bonus_10 = bool(b.get('10', False))
    ev.bonus_11 = bool(b.get('11', False))
    ev.bonus_12 = bool(b.get('12', False))

    ev.submitted_at = datetime.utcnow().isoformat()
    db.session.commit()
    return jsonify({"status": "success"})


# ─── VIDEO GUIDES ROUTES ────────────────────────────────────────────────────

@api_bp.route('/videos', methods=['GET'])
@login_required
def list_videos():
    """List all uploaded guide videos."""
    os.makedirs(VIDEO_UPLOAD_FOLDER, exist_ok=True)
    videos = []
    if os.path.isdir(VIDEO_UPLOAD_FOLDER):
        for fname in sorted(os.listdir(VIDEO_UPLOAD_FOLDER)):
            if allowed_video(fname):
                title = os.path.splitext(fname)[0].replace('_', ' ').replace('-', ' ').title()
                videos.append({
                    "filename": fname,
                    "title": title,
                    "url": f"/static/videos/{fname}"
                })
    return jsonify({"videos": videos})


@api_bp.route('/videos/upload', methods=['POST'])
@login_required
def upload_video():
    """Admin-only: upload a guide video."""
    if not is_admin_user():
        return jsonify({"error": "Forbidden"}), 403
    if 'video' not in request.files:
        return jsonify({"error": "No file part"}), 400
    file = request.files['video']
    if file.filename == '':
        return jsonify({"error": "No selected file"}), 400
    if not allowed_video(file.filename):
        return jsonify({"error": "Invalid file type"}), 400
    filename = secure_filename(file.filename)
    os.makedirs(VIDEO_UPLOAD_FOLDER, exist_ok=True)
    file.save(os.path.join(VIDEO_UPLOAD_FOLDER, filename))
    return jsonify({"status": "uploaded", "filename": filename})



@api_bp.route('/videos/<filename>', methods=['DELETE'])
@login_required
def delete_video(filename):
    """Admin-only: delete a guide video."""
    if not is_admin_user():
        return jsonify({"error": "Forbidden"}), 403
    safe = secure_filename(filename)
    path = os.path.join(VIDEO_UPLOAD_FOLDER, safe)
    if os.path.exists(path):
        os.remove(path)
        return jsonify({"status": "deleted"})
    return jsonify({"error": "File not found"}), 404


# ─── PDF MANUALS ROUTES ───────────────────────────────────────────────────────

@api_bp.route('/pdfs', methods=['GET'])
@login_required
def list_pdfs():
    """List all uploaded training PDFs and documents."""
    os.makedirs(PDF_UPLOAD_FOLDER, exist_ok=True)
    pdfs = []
    if os.path.isdir(PDF_UPLOAD_FOLDER):
        for fname in sorted(os.listdir(PDF_UPLOAD_FOLDER)):
            if fname.lower().endswith(tuple(ALLOWED_PDF_EXTENSIONS)) and not fname.startswith('.'):
                title = os.path.splitext(fname)[0].replace('_', ' ').replace('-', ' ').title()
                pdfs.append({
                    "filename": fname,
                    "title": title,
                    "url": f"/static/pdfs/{fname}"
                })
    return jsonify({"pdfs": pdfs})


@api_bp.route('/pdfs/upload', methods=['POST'])
@login_required
def upload_pdf():
    """Admin-only: upload a training PDF or document."""
    if not is_admin_user():
        return jsonify({"error": "Forbidden"}), 403
    if 'pdf' not in request.files:
        return jsonify({"error": "No file part"}), 400
    file = request.files['pdf']
    if file.filename == '':
        return jsonify({"error": "No selected file"}), 400
    ext = file.filename.rsplit('.', 1)[-1].lower() if '.' in file.filename else ''
    if ext not in ALLOWED_PDF_EXTENSIONS:
        return jsonify({"error": "Invalid file type. Only PDF or document files allowed."}), 400
    filename = secure_filename(file.filename)
    os.makedirs(PDF_UPLOAD_FOLDER, exist_ok=True)
    file.save(os.path.join(PDF_UPLOAD_FOLDER, filename))
    return jsonify({"status": "uploaded", "filename": filename})


@api_bp.route('/pdfs/<filename>', methods=['DELETE'])
@login_required
def delete_pdf(filename):
    """Admin-only: delete a training PDF manual."""
    if not is_admin_user():
        return jsonify({"error": "Forbidden"}), 403
    safe = secure_filename(filename)
    path = os.path.join(PDF_UPLOAD_FOLDER, safe)
    if os.path.exists(path):
        os.remove(path)
        return jsonify({"status": "deleted"})
    return jsonify({"error": "File not found"}), 404


@api_bp.route('/bible/verse', methods=['GET'])
@login_required
def api_get_verse():
    """Fetch exact scripture memory verse text across translations (Index-based)."""
    from engine import get_verse_text
    ref = request.args.get('ref', '').strip()
    version = request.args.get('version', 'NIV').strip()
    
    text, actual_version, clean_ref, passages = get_verse_text(ref, version)
    if not text:
        return jsonify({"error": "Verse not found in translation", "ref": ref, "version": actual_version}), 404
        
    return jsonify({
        "reference": clean_ref or ref,
        "version": actual_version,
        "text": text,
        "passages": passages
    })


@api_bp.route('/bible/versions', methods=['GET'])
@login_required
def api_get_versions():
    """Dynamically list available Bible translations discovered by engine."""
    from engine import get_available_versions
    return jsonify({"versions": get_available_versions()})

@api_bp.get('/milestone')
@login_required
def milestone_points():
    from admin_progress import member_report
    board = CardState.query.filter_by(user_id=current_user.id).order_by(CardState.id.desc()).first()
    report = member_report(current_user, board, ArchivedCard.query.filter_by(user_id=current_user.id).all(),
                           SessionEvaluation.query.filter_by(user_id=current_user.id).all())
    response = jsonify(userId=current_user.id, points=report['member']['totalPoints'])
    response.headers['Cache-Control'] = 'private, no-store'
    return response
