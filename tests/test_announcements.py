import io
import os
import tempfile
import unittest


class AnnouncementTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.folder=tempfile.TemporaryDirectory()
        os.environ['DATABASE_URL']='sqlite:///'+cls.folder.name+'/announcements.db'
        os.environ['ADMIN_EMAILS']='announcement-admin@example.test'
        from app import app
        from models import db, User, Course, PegGroup, Participation, PegLeader
        cls.app=app
        app.config.update(TESTING=True)
        cls.old_instance=app.instance_path;app.instance_path=cls.folder.name
        with app.app_context():
            for n in range(1,7):db.session.add(User(id=n,name=f'Member {n}',email='announcement-admin@example.test' if n==1 else f'ann-{n}@example.test',google_id=f'ann-{n}'))
            db.session.flush();course=Course.query.first()
            for n in [1,2]:db.session.add(PegGroup(id=n,course_id=course.id,name=f'PEG {n}',name_key=f'peg {n}',policy='mixed',minimum=1,maximum=8))
            db.session.flush()
            for uid,gid in [(2,1),(3,1),(4,2),(5,2)]:db.session.add(Participation(user_id=uid,mode='course',group_id=gid,course_id=course.id))
            db.session.add(PegLeader(user_id=2,group_id=1));db.session.add(PegLeader(user_id=4,group_id=2));db.session.commit()

    @classmethod
    def tearDownClass(cls):
        cls.app.instance_path=cls.old_instance
        cls.folder.cleanup()

    def client(self,uid):
        client=self.app.test_client()
        with client.session_transaction() as s:s['_user_id']=str(uid)
        csrf=client.get('/api/announcements').json['csrf']
        return client,{'X-CSRF-Token':csrf}

    def test_bell_is_available_to_all_but_notify_navigation_is_publisher_only(self):
        for uid,publisher in [(1,True),(2,True),(3,False),(6,False)]:
            client,_=self.client(uid)
            html=client.get('/').get_data(as_text=True)
            self.assertIn('id="ann-topbar-bell"',html)
            self.assertEqual('id="ann-notify-nav"' in html,publisher)

    def test_archive_review_restore_and_original_audience(self):
        leader,headers=self.client(2)
        member,mh=self.client(3)
        other,oh=self.client(4)
        created=leader.post('/api/announcements',data={'title':'Archive lifecycle','body':'Preparation notes','audience':'pegs','groups':'1'},headers=headers)
        pid=created.json['id']
        leader.post(f'/api/announcements/{pid}/archive',headers=headers)
        self.assertIn(pid,[p['id'] for p in leader.get('/api/announcements').json['archivedPosts']])
        self.assertNotIn(pid,[p['id'] for p in member.get('/api/announcements').json['posts']])
        self.assertEqual(member.get('/api/announcements').json['archivedPosts'],[])
        self.assertNotIn(pid,[p['id'] for p in other.get('/api/announcements').json['archivedPosts']])
        self.assertEqual(other.post(f'/api/announcements/{pid}/restore',headers=oh).status_code,403)
        self.assertEqual(leader.post(f'/api/announcements/{pid}/restore').status_code,403)
        self.assertEqual(leader.post(f'/api/announcements/{pid}/restore',headers=headers).status_code,200)
        self.assertIn(pid,[p['id'] for p in member.get('/api/announcements').json['posts']])
        self.assertNotIn(pid,[p['id'] for p in other.get('/api/announcements').json['posts']])
        leader.post(f'/api/announcements/{pid}/archive',headers=headers)

    def test_page_serves_complete_composer_layout_and_matching_styles(self):
        client,_=self.client(1)
        page=client.get('/')
        self.assertEqual(page.status_code,200)
        html=page.get_data(as_text=True)
        for text in ['ann-message-panel','ann-poster-panel','Message &amp; audience','Make it visual','ann-shuffle-typography','announcements.css?v=6']:
            self.assertIn(text,html)

    def test_audiences_attachments_reads_and_role_boundaries(self):
        admin,ah=self.client(1);leader,lh=self.client(2);member,mh=self.client(3);other,oh=self.client(5);personal,ph=self.client(6)
        self.assertFalse(personal.get('/api/announcements').json['canPublish'])
        payload={'title':'PEG notice','body':'Only PEG 1 should read this.','audience':'pegs','groups':'1'}
        self.assertEqual(member.post('/api/announcements',data=payload,headers=mh).status_code,403)
        self.assertEqual(leader.post('/api/announcements',data={**payload,'audience':'all'},headers=lh).status_code,403)
        self.assertEqual(leader.post('/api/announcements',data={**payload,'groups':'2'},headers=lh).status_code,403)
        self.assertEqual(leader.post('/api/announcements',data=payload).status_code,403)
        from PIL import Image
        image=io.BytesIO();Image.new('RGB',(10,10),'green').save(image,format='PNG');image.seek(0)
        upload={**payload,'poster':(image,'poster.png')}
        response=leader.post('/api/announcements',data=upload,headers=lh)
        self.assertEqual(response.status_code,201);pid=response.json['id']
        wall=member.get('/api/announcements').json
        self.assertEqual(wall['unread'],1);self.assertFalse(wall['posts'][0]['canManage'])
        self.assertEqual(other.get('/api/announcements').json['posts'],[])
        self.assertEqual(personal.get('/api/announcements').json['posts'],[])
        attachment=member.get(f'/api/announcements/{pid}/poster')
        self.assertEqual(attachment.status_code,200);attachment.close()
        self.assertEqual(other.get(f'/api/announcements/{pid}/poster').status_code,404)
        self.assertEqual(member.post('/api/announcements/read',json={'ids':[pid]},headers=mh).status_code,200)
        self.assertEqual(member.get('/api/announcements').json['unread'],0)
        self.assertEqual(leader.get('/api/announcements').json['unread'],1)
        self.assertEqual(other.post(f'/api/announcements/{pid}/archive',headers=oh).status_code,403)
        self.assertEqual(admin.post('/api/announcements',data={'title':'Team','body':'For everyone','audience':'all'},headers=ah).status_code,201)
        self.assertEqual(len(personal.get('/api/announcements').json['posts']),1)
        self.assertEqual(leader.post(f'/api/announcements/{pid}/archive',headers=lh).status_code,200)
        self.assertFalse(any(p['id']==pid for p in member.get('/api/announcements').json['posts']))
        self.assertEqual(member.get(f'/api/announcements/{pid}/poster').status_code,404)

    def test_upload_validation_and_revoked_leader(self):
        leader,lh=self.client(4)
        payload={'title':'Invalid poster','body':'Test','audience':'pegs','groups':'2','poster':(io.BytesIO(b'<svg onload="alert(1)"></svg>'),'poster.png')}
        self.assertEqual(leader.post('/api/announcements',data=payload,headers=lh).status_code,400)
        self.assertEqual(leader.post('/api/announcements',data={'title':'','body':'Test','audience':'pegs','groups':'2'},headers=lh).status_code,400)
        from models import Participation,db
        with self.app.app_context():db.session.get(Participation,4).mode='personal';db.session.commit()
        self.assertFalse(leader.get('/api/announcements').json['canPublish'])
        self.assertEqual(leader.post('/api/announcements',data={'title':'No access','body':'Test','audience':'pegs','groups':'2'},headers=lh).status_code,403)
