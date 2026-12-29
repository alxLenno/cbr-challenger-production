from typing import Any
from flask_sqlalchemy import SQLAlchemy
from flask_login import UserMixin

db = SQLAlchemy()

class User(UserMixin, db.Model):
    __tablename__ = 'users'

    def __init__(self, **kwargs: Any) -> None:
        super().__init__(**kwargs)
    id = db.Column(db.Integer, primary_key=True)
    google_id = db.Column(db.String(120), unique=True, nullable=False)
    email = db.Column(db.String(120), unique=True, nullable=False)
    name = db.Column(db.String(120), nullable=True)
    profile_pic = db.Column(db.String(255), nullable=True)
    
    # Relationship to cards
    cards = db.relationship('CardState', backref='user', lazy=True)
    archives = db.relationship('ArchivedCard', backref='user', lazy=True)

class CardState(db.Model):
    __tablename__ = 'card_states'

    def __init__(self, **kwargs: Any) -> None:
        super().__init__(**kwargs)
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    current_card_id = db.Column(db.Integer, default=1)
    active_instance_id = db.Column(db.String(100), nullable=True)
    round = db.Column(db.Integer, default=1)
    commencing_date = db.Column(db.String(20), nullable=False)
    theme = db.Column(db.String(10), default='dark')
    contact = db.Column(db.String(120), nullable=True)
    church = db.Column(db.String(120), nullable=True)
    peg = db.Column(db.String(120), nullable=True)
    cohort = db.Column(db.String(120), nullable=True)
    course_id = db.Column(db.Integer, db.ForeignKey('courses.id'), nullable=True)
    
    weaknesses = db.relationship('Weakness', backref='card_state', lazy=True, cascade="all, delete-orphan")
    days = db.relationship('DailyLog', backref='card_state', lazy=True, cascade="all, delete-orphan")
    weeks = db.relationship('WeekLog', backref='card_state', lazy=True, cascade="all, delete-orphan")

class Weakness(db.Model):
    __tablename__ = 'weaknesses'

    def __init__(self, **kwargs: Any) -> None:
        super().__init__(**kwargs)
    id = db.Column(db.Integer, primary_key=True)
    card_state_id = db.Column(db.Integer, db.ForeignKey('card_states.id'), nullable=False)
    name = db.Column(db.String(120), nullable=True)
    action = db.Column(db.String(255), nullable=True)

class WeekLog(db.Model):
    __tablename__ = 'week_logs'

    def __init__(self, **kwargs: Any) -> None:
        super().__init__(**kwargs)
    id = db.Column(db.Integer, primary_key=True)
    card_state_id = db.Column(db.Integer, db.ForeignKey('card_states.id'), nullable=False)
    week_number = db.Column(db.Integer, nullable=False)
    shared_fid = db.Column(db.Boolean, default=False)

class DailyLog(db.Model):
    __tablename__ = 'daily_logs'

    def __init__(self, **kwargs: Any) -> None:
        super().__init__(**kwargs)
    id = db.Column(db.Integer, primary_key=True)
    card_state_id = db.Column(db.Integer, db.ForeignKey('card_states.id'), nullable=False)
    day_number = db.Column(db.Integer, nullable=False)
    waking_time = db.Column(db.String(10), nullable=True)
    bible_book = db.Column(db.String(50), nullable=True)
    start_chapter = db.Column(db.Integer, default=0)
    end_chapter = db.Column(db.Integer, default=0)
    reading_passages = db.Column(db.JSON, nullable=True)
    morning_chapters = db.Column(db.Integer, default=0)
    later_chapters = db.Column(db.Integer, default=0)
    recited_memory = db.Column(db.Boolean, default=False)
    fid_journaling = db.Column(db.Boolean, default=False)
    prayer_10mins = db.Column(db.Boolean, default=False)
    data_validity = db.Column(db.Boolean, default=False)
    fid_focus = db.Column(db.Text, nullable=True)
    fid_insight = db.Column(db.Text, nullable=True)
    fid_doing = db.Column(db.Text, nullable=True)
    scripture_memorized = db.Column(db.String(120), nullable=True)
    prayer_topic = db.Column(db.String(255), nullable=True)
    cb_id = db.Column(db.String(10), nullable=True)
    cb_solution = db.Column(db.String(255), nullable=True)
    cb_scripture = db.Column(db.String(255), nullable=True)
    cb_resolved = db.Column(db.Boolean, default=False)
    log_timestamp = db.Column(db.String(30), nullable=True)
    
    # Study Method Fields
    study_method = db.Column(db.String(20), default='FID')
    dif_discovery = db.Column(db.Text, nullable=True)
    dif_insight = db.Column(db.Text, nullable=True)
    dif_fruit = db.Column(db.Text, nullable=True)
    journal_notes = db.Column(db.Text, nullable=True)
    open_observation = db.Column(db.Text, nullable=True)
    open_principles = db.Column(db.Text, nullable=True)
    open_experience = db.Column(db.Text, nullable=True)
    open_need = db.Column(db.Text, nullable=True)
    persons_personal = db.Column(db.Text, nullable=True)
    persons_english = db.Column(db.Text, nullable=True)
    persons_references = db.Column(db.Text, nullable=True)
    persons_satan = db.Column(db.Text, nullable=True)
    persons_obedience = db.Column(db.Text, nullable=True)
    persons_note = db.Column(db.Text, nullable=True)
    persons_stirring = db.Column(db.Text, nullable=True)

class ArchivedCard(db.Model):
    __tablename__ = 'archived_cards'

    def __init__(self, **kwargs: Any) -> None:
        super().__init__(**kwargs)
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    instance_id = db.Column(db.String(100), unique=True, nullable=False)
    card_id = db.Column(db.Integer, nullable=False)
    round = db.Column(db.Integer, default=1)
    commencing_date = db.Column(db.String(20), nullable=False)
    total_score = db.Column(db.Integer, default=0)
    total_laxity = db.Column(db.Integer, default=0)
    saved_at = db.Column(db.String(30), nullable=False)
    snapshot_data = db.Column(db.JSON, nullable=False)

class SessionEvaluation(db.Model):
    __tablename__ = 'session_evaluations'

    def __init__(self, **kwargs: Any) -> None:
        super().__init__(**kwargs)
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    session_number = db.Column(db.Integer, nullable=False)  # 1-7, mirrors card_id

    # Diligence criteria (1-6), each true = 10 pts
    diligence_1 = db.Column(db.Boolean, default=False)  # Arrived on TIME
    diligence_2 = db.Column(db.Boolean, default=False)  # Completed ALL session activities
    diligence_3 = db.Column(db.Boolean, default=False)  # 3 review meetings with PEs
    diligence_4 = db.Column(db.Boolean, default=False)  # Scripture Memory & Data Validity 25+ days
    diligence_5 = db.Column(db.Boolean, default=False)  # ORDERLY (mobile off, verses on cards)
    diligence_6 = db.Column(db.Boolean, default=False)  # Promoted CBR (3 people / loaned book)

    # Growth points auto-pulled from archived card score
    growth_points = db.Column(db.Integer, default=0)

    # Bonus items (7-12), each true = 50 pts at end of course
    bonus_7  = db.Column(db.Boolean, default=False)  # Listed 10+ people, brought 5 to next class
    bonus_8  = db.Column(db.Boolean, default=False)  # Practised CBR beyond 5am and 5 chapters
    bonus_9  = db.Column(db.Boolean, default=False)  # Prayed back entire Psalm 119
    bonus_10 = db.Column(db.Boolean, default=False)  # 7 recitation checks on course Scriptures
    bonus_11 = db.Column(db.Boolean, default=False)  # Completed writing principles for all CBs
    bonus_12 = db.Column(db.Boolean, default=False)  # Attended ALL training sessions

    submitted_at = db.Column(db.String(30), nullable=True)

    __table_args__ = (
        db.UniqueConstraint('user_id', 'session_number', name='uq_user_session'),
    )

class Course(db.Model):
    __tablename__ = 'courses'
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(120), nullable=False)
    cohort = db.Column(db.String(120), nullable=False)
    cohort_key = db.Column(db.String(120), nullable=False, unique=True)


class PegGroup(db.Model):
    __tablename__ = 'peg_groups'
    id = db.Column(db.Integer, primary_key=True)
    course_id = db.Column(db.Integer, db.ForeignKey('courses.id'), nullable=False)
    name = db.Column(db.String(120), nullable=False)
    name_key = db.Column(db.String(120), nullable=False)
    policy = db.Column(db.String(12), nullable=False, default='mixed')
    minimum = db.Column(db.Integer, nullable=False, default=3)
    maximum = db.Column(db.Integer, nullable=False, default=8)
    __table_args__ = (db.UniqueConstraint('course_id', 'name_key', name='uq_course_peg'),)


class Participation(db.Model):
    __tablename__ = 'participation'
    user_id = db.Column(db.Integer, db.ForeignKey('users.id'), primary_key=True)
    mode = db.Column(db.String(12), nullable=False, default='personal')
    gender = db.Column(db.String(12), nullable=False, default='unspecified')
    course_id = db.Column(db.Integer, db.ForeignKey('courses.id'), nullable=True)
    group_id = db.Column(db.Integer, db.ForeignKey('peg_groups.id'), nullable=True)
    requested_cohort = db.Column(db.String(120), nullable=False, default='')
    requested_peg = db.Column(db.String(120), nullable=False, default='')


class PegLeader(db.Model):
    __tablename__ = 'peg_leaders'
    id = db.Column(db.Integer, primary_key=True)
    group_id = db.Column(db.Integer, db.ForeignKey('peg_groups.id'), nullable=False)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    __table_args__ = (db.UniqueConstraint('group_id', 'user_id', name='uq_peg_leader'),)


class OverallAdmin(db.Model):
    __tablename__ = 'overall_admins'
    user_id = db.Column(db.Integer, db.ForeignKey('users.id'), primary_key=True)
    granted_by_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    granted_at = db.Column(db.String(30), nullable=False)


class AdminAccessEvent(db.Model):
    __tablename__ = 'admin_access_events'
    id = db.Column(db.Integer, primary_key=True)
    actor_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    target_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    action = db.Column(db.String(12), nullable=False)
    occurred_at = db.Column(db.String(30), nullable=False)


def auto_migrate_db(app):
    """
    Safely ensures all tables and new columns exist without requiring Alembic/manual migrations.
    Works seamlessly locally, on Railway, and when deployed on PythonAnywhere.
    """
    with app.app_context():
        db.create_all()
        try:
            from sqlalchemy import inspect, text
            inspector = inspect(db.engine)
            if 'card_states' in inspector.get_table_names():
                existing_cols = [c['name'] for c in inspector.get_columns('card_states')]
                if 'active_instance_id' not in existing_cols:
                    db.session.execute(text("ALTER TABLE card_states ADD COLUMN active_instance_id VARCHAR(100)"))
                if 'peg' not in existing_cols:
                    db.session.execute(text("ALTER TABLE card_states ADD COLUMN peg VARCHAR(120)"))
                if 'cohort' not in existing_cols:
                    db.session.execute(text("ALTER TABLE card_states ADD COLUMN cohort VARCHAR(120)"))
                if 'round' not in existing_cols:
                    db.session.execute(text("ALTER TABLE card_states ADD COLUMN round INTEGER DEFAULT 1"))
                if 'course_id' not in existing_cols:
                    db.session.execute(text("ALTER TABLE card_states ADD COLUMN course_id INTEGER"))
            if 'archived_cards' in inspector.get_table_names():
                existing_cols = [c['name'] for c in inspector.get_columns('archived_cards')]
                if 'round' not in existing_cols:
                    db.session.execute(text("ALTER TABLE archived_cards ADD COLUMN round INTEGER DEFAULT 1"))
            if 'daily_logs' in inspector.get_table_names():
                existing_cols = [c['name'] for c in inspector.get_columns('daily_logs')]
                if 'dif_discovery' not in existing_cols:
                    db.session.execute(text("ALTER TABLE daily_logs ADD COLUMN dif_discovery TEXT"))
                if 'dif_insight' not in existing_cols:
                    db.session.execute(text("ALTER TABLE daily_logs ADD COLUMN dif_insight TEXT"))
                if 'dif_fruit' not in existing_cols:
                    db.session.execute(text("ALTER TABLE daily_logs ADD COLUMN dif_fruit TEXT"))
                if 'journal_notes' not in existing_cols:
                    db.session.execute(text("ALTER TABLE daily_logs ADD COLUMN journal_notes TEXT"))
                if 'reading_passages' not in existing_cols:
                    db.session.execute(text("ALTER TABLE daily_logs ADD COLUMN reading_passages JSON"))
            from card_numbering import migrate_card_numbering, apply_requested_card_label
            migrate_card_numbering(db)
            apply_requested_card_label(db)
            if not Course.query.first():
                db.session.add(Course(name='CBR Course',cohort='Cohort 18',cohort_key='cohort 18'))
            db.session.commit()
        except Exception as e:
            print("Auto-migration note:", e)
            db.session.rollback()


class Announcement(db.Model):
    __tablename__ = 'announcements'
    id = db.Column(db.Integer, primary_key=True)
    author_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    title = db.Column(db.String(160), nullable=False)
    body = db.Column(db.Text, nullable=False)
    audience = db.Column(db.String(12), nullable=False)
    group_ids = db.Column(db.JSON, nullable=False, default=list)
    poster = db.Column(db.String(80), nullable=True)
    created_at = db.Column(db.String(32), nullable=False)
    archived = db.Column(db.Boolean, nullable=False, default=False)


class AnnouncementRead(db.Model):
    __tablename__ = 'announcement_reads'
    user_id = db.Column(db.Integer, db.ForeignKey('users.id'), primary_key=True)
    announcement_id = db.Column(db.Integer, db.ForeignKey('announcements.id'), primary_key=True)
    read_at = db.Column(db.String(32), nullable=False)
