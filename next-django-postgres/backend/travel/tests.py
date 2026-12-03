from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from travel.models import Business, Destination, UserProfile

User = get_user_model()


class NepalCompanionApiTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.pokhara = Destination.objects.create(
            slug="pokhara-phewa-lake",
            name="Pokhara & Phewa Lake",
            region="Gandaki Province",
            category="Lakes & Mountain Views",
            short_description="Lakeside gateway to the Annapurna massif.",
            description="Peaceful lakeside city with snow-capped Himalayan views.",
            image_url="/src/assets/images/hero_himalayas_annapurna_1796118949394.jpg",
            lat=28.2096,
            lng=83.9856,
            climate="Temperate",
            budget_tier="mid-range",
            best_months=["Oct", "Nov", "Mar", "Apr"],
            tags=["lakes", "mountains", "peaceful", "family"],
            entry_fee_npr_foreign=200,
        )
        self.tourist = User.objects.create_user(username="tourist@example.com", email="tourist@example.com", password="Password123!")
        UserProfile.objects.create(user=self.tourist, display_name="Maya", role="tourist")

        self.admin = User.objects.create_user(username="admin@example.com", email="admin@example.com", password="Password123!", is_staff=True)
        UserProfile.objects.create(user=self.admin, display_name="Admin", role="admin")

    def test_one_word_synonym_search(self):
        res = self.client.get("/api/v1/destinations?q=Lake")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["total"], 1)
        self.assertEqual(res.data["items"][0]["slug"], "pokhara-phewa-lake")

    def test_cost_estimator_tiers(self):
        res = self.client.post(
            "/api/v1/estimates/cost-time",
            {"destinationSlugs": ["pokhara-phewa-lake"], "days": 5, "travelers": 2, "currency": "USD"},
            format="json",
        )
        self.assertEqual(res.status_code, 200)
        tiers = res.data["tiers"]
        self.assertEqual(len(tiers), 3)
        self.assertLess(tiers[0]["totalNpr"], tiers[1]["totalNpr"])
        self.assertLess(tiers[1]["totalNpr"], tiers[2]["totalNpr"])

    def test_business_verification_requires_admin(self):
        self.client.force_authenticate(user=self.tourist)
        create_res = self.client.post(
            "/api/v1/businesses",
            {
                "name": "Phewa Guesthouse",
                "category": "Guesthouse",
                "region": "Gandaki Province",
                "destinationSlug": "pokhara-phewa-lake",
                "description": "Family-run lakeside stay",
                "isVerified": True,  # Attempted privilege escalation must be ignored
            },
            format="json",
        )
        self.assertEqual(create_res.status_code, 201)
        self.assertFalse(create_res.data["isVerified"])
        self.assertEqual(create_res.data["verificationStatus"], "pending")

        biz_id = create_res.data["id"]
        forbidden = self.client.post(f"/api/v1/businesses/{biz_id}/verify", {"status": "verified"}, format="json")
        self.assertEqual(forbidden.status_code, 403)

        self.client.force_authenticate(user=self.admin)
        approved = self.client.post(f"/api/v1/businesses/{biz_id}/verify", {"status": "verified"}, format="json")
        self.assertEqual(approved.status_code, 200)
        self.assertTrue(approved.data["isVerified"])
        self.assertTrue(Business.objects.get(id=biz_id).is_verified)
