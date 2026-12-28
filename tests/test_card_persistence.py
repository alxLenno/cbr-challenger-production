import os
import tempfile
import unittest


class CardPersistenceTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp_dir = tempfile.TemporaryDirectory()
        database_path = os.path.join(cls.temp_dir.name, "card-persistence.db")
        os.environ["DATABASE_URL"] = f"sqlite:///{database_path}"
        os.environ["SECRET_KEY"] = "card-persistence-test"

        from app import app
        from models import ArchivedCard, User, db

        cls.app = app
        cls.db = db
        cls.User = User
        cls.ArchivedCard = ArchivedCard
        cls.app.config.update(TESTING=True)

        with cls.app.app_context():
            cls.user = User(
                google_id="persistence-test-user",
                email="persistence@example.test",
                name="Persistence Tester",
            )
            db.session.add(cls.user)
            db.session.commit()
            cls.user_id = cls.user.id

    @classmethod
    def tearDownClass(cls):
        with cls.app.app_context():
            cls.db.session.remove()
            cls.db.engine.dispose()
        cls.temp_dir.cleanup()

    def setUp(self):
        self.client = self.app.test_client()
        with self.client.session_transaction() as session:
            session["_user_id"] = str(self.user_id)
            session["_fresh"] = True

    @staticmethod
    def make_state(card_id, instance_id, note):
        return {
            "username": "Persistence Tester",
            "currentCardId": card_id,
            "activeInstanceId": instance_id,
            "commencingDate": "2026-08-03",
            "theme": "dark",
            "contact": "",
            "church": "",
            "peg": "",
            "cohort": "",
            "weaknesses": [{"name": "", "action": ""}] * 3,
            "days": [{
                "dayNumber": 1,
                "wakingTime": "",
                "morningChapters": 0,
                "laterChapters": 0,
                "studyMethod": "FID",
                "fidFocus": note,
            }],
            "weeks": [{"weekNumber": 1, "sharedFid": False}],
            "savedCards": [{
                "instanceId": instance_id,
                "currentCardId": card_id,
                "cardId": card_id,
                "commencingDate": "2026-08-03",
                "username": "Persistence Tester",
                "weaknesses": [{"name": "", "action": ""}] * 3,
                "days": [{
                    "dayNumber": 1,
                    "wakingTime": "",
                    "morningChapters": 0,
                    "laterChapters": 0,
                    "studyMethod": "FID",
                    "fidFocus": note,
                }],
                "weeks": [{"weekNumber": 1, "sharedFid": False}],
                "totalScore": 0,
                "totalLaxity": 0,
                "savedAt": "2026-08-17T10:00:00",
            }],
        }

    def test_partial_progress_survives_switch_and_restore(self):
        card_one_id = "card_1_partial-progress"
        card_two_id = "card_2_partial-progress"

        first_save = self.make_state(1, card_one_id, "First partial note")
        response = self.client.post("/api/save_state", json=first_save)
        self.assertEqual(response.status_code, 200)

        first_save["days"][0]["fidFocus"] = "Updated partial note"
        first_save["savedCards"][0]["days"][0]["fidFocus"] = "Updated partial note"
        response = self.client.post("/api/save_state", json=first_save)
        self.assertEqual(response.status_code, 200)

        with self.app.app_context():
            matching = self.ArchivedCard.query.filter_by(
                user_id=self.user_id,
                instance_id=card_one_id,
            ).all()
            self.assertEqual(len(matching), 1)
            self.assertEqual(
                matching[0].snapshot_data["days"][0]["fidFocus"],
                "Updated partial note",
            )

        card_two = self.make_state(2, card_two_id, "Card two partial note")
        card_two["savedCards"] = first_save["savedCards"] + card_two["savedCards"]
        response = self.client.post("/api/save_state", json=card_two)
        self.assertEqual(response.status_code, 200)

        state = self.client.get("/api/state").get_json()
        snapshots = {card["instanceId"]: card for card in state["savedCards"]}
        self.assertEqual(state["activeInstanceId"], card_two_id)
        self.assertEqual(
            snapshots[card_one_id]["days"][0]["fidFocus"],
            "Updated partial note",
        )
        self.assertEqual(
            snapshots[card_two_id]["days"][0]["fidFocus"],
            "Card two partial note",
        )

        restored = dict(snapshots[card_one_id])
        restored["activeInstanceId"] = card_one_id
        restored["savedCards"] = list(snapshots.values())
        response = self.client.post("/api/save_state", json=restored)
        self.assertEqual(response.status_code, 200)

        restored_state = self.client.get("/api/state").get_json()
        self.assertEqual(restored_state["currentCardId"], 1)
        self.assertEqual(restored_state["activeInstanceId"], card_one_id)
        self.assertEqual(
            restored_state["days"][0]["fidFocus"],
            "Updated partial note",
        )

    def test_cohort_and_peg_survive_save_reload_and_archive(self):
        state = self.make_state(2, "card_2_profile-details", "Profile details")
        state.update({"cohort": "Cohort 12", "peg": "PEG 8"})
        state["savedCards"][0].update({"cohort": "Cohort 12", "peg": "PEG 8"})
        response = self.client.post("/api/save_state", json=state)
        self.assertEqual(response.status_code, 200)
        restored = self.client.get("/api/state").get_json()
        self.assertEqual(restored["cohort"], "Cohort 12")
        self.assertEqual(restored["peg"], "PEG 8")
        snapshot = next(card for card in restored["savedCards"]
                        if card["instanceId"] == "card_2_profile-details")
        self.assertEqual(snapshot["cohort"], "Cohort 12")
        self.assertEqual(snapshot["peg"], "PEG 8")

    def test_multi_book_reading_ranges_survive_save_and_reload(self):
        instance_id = "card_4_multi-book-reading"
        state = self.make_state(4, instance_id, "Split reading")
        split_day = state["days"][0]
        split_day.update({
            "bibleBook": "Genesis",
            "startChapter": 48,
            "endChapter": 50,
            "readingPassages": [
                {"book": "Genesis", "startChapter": 48, "endChapter": 50},
                {"book": "Exodus", "startChapter": 1, "endChapter": 1},
            ],
            "morningChapters": 0,
            "laterChapters": 4,
        })
        state["savedCards"][0]["days"][0] = dict(split_day)

        response = self.client.post("/api/save_state", json=state)
        self.assertEqual(response.status_code, 200)

        restored = self.client.get("/api/state").get_json()
        restored_day = restored["days"][0]
        self.assertEqual(restored_day["laterChapters"], 4)
        self.assertEqual(
            restored_day["readingPassages"],
            [
                {"book": "Genesis", "startChapter": 48, "endChapter": 50},
                {"book": "Exodus", "startChapter": 1, "endChapter": 1},
            ],
        )

    def test_distinct_instances_same_date_and_level_do_not_overwrite(self):
        for instance,score in [('identity-a',3),('identity-b',14)]:
            response=self.client.post('/api/archive',json={'instanceId':instance,'currentCardId':8,'commencingDate':'2026-10-26','round':1,'totalScore':score,'totalLaxity':40-score,'savedAt':'2026-11-23','days':[],'weeks':[]})
            self.assertEqual(response.status_code,200)
        with self.app.app_context():
            rows=self.ArchivedCard.query.filter(self.ArchivedCard.instance_id.in_(['identity-a','identity-b'])).all()
            self.assertEqual({r.instance_id:r.total_score for r in rows},{'identity-a':3,'identity-b':14})
        response=self.client.post('/api/archive',json={'instanceId':'identity-a','currentCardId':6,'commencingDate':'2026-10-26'})
        self.assertEqual(response.status_code,409)


if __name__ == "__main__":
    unittest.main()
