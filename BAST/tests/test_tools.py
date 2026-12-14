from __future__ import annotations

import tempfile
import unittest
import zipfile
from pathlib import Path

from tools.archive_engine.store import canonical_url, sanitise_html
from tools.price_auditor.engine import extract_offer, normalise_amount
from tools.browser_firewall.policy import build_init_script
from tools.portability_auditor.audit import inventory, export_portable_bundle
from tools.resource_governor.engine import evaluate_pressure
from tools.attestation.issuer import _hash_to_group

class ArchiveTests(unittest.TestCase):
    def test_canonical_url_removes_trackers_and_secret_values(self):
        self.assertEqual(canonical_url("https://example.com/item?sku=7&utm_source=mail&access_token=secret#section"),"https://example.com/item?sku=7")

    def test_sanitiser_removes_executable_content_and_unsafe_links(self):
        html="""<html><head><title>Example</title><script>alert(1)</script></head><body>
        <form><input name="password"></form><p onclick="steal()">Visible</p>
        <a href="javascript:alert(1)">unsafe</a><a href="/article?token=secret">article</a></body></html>"""
        title,safe,links=sanitise_html(html,"https://example.com")
        self.assertEqual(title,"Example")
        self.assertNotIn("<script",safe.lower())
        self.assertNotIn("<form",safe.lower())
        self.assertNotIn("onclick",safe.lower())
        self.assertEqual(links,["https://example.com/article"])

class PriceTests(unittest.TestCase):
    def test_amount_normalisation(self):
        self.assertEqual(normalise_amount("$1,299.50 AUD"),1299.5)
        self.assertIsNone(normalise_amount("not a price"))

    def test_jsonld_product_offer(self):
        html="""<html><head><title>Keyboard</title>
        <script type="application/ld+json">{"@type":"Product","name":"Keyboard","offers":{"@type":"Offer","price":"89.95","priceCurrency":"AUD","availability":"https://schema.org/InStock"}}</script>
        </head><body></body></html>"""
        offer=extract_offer(html,"https://store.example/keyboard")
        self.assertEqual(offer["label"],"Keyboard")
        self.assertEqual(offer["amount"],89.95)
        self.assertEqual(offer["currency"],"AUD")
        self.assertEqual(offer["availability"],"InStock")

class FirewallTests(unittest.TestCase):
    def test_guard_script_is_configurable_and_does_not_take_over_shortcuts(self):
        script=build_init_script()
        self.assertIn("history-push-blocked",script)
        self.assertIn("external-protocol-blocked",script)
        self.assertIn("contextmenu",script)
        self.assertNotIn("Control+f",script)
        self.assertNotIn("Alt+Left",script)

class ResourceTests(unittest.TestCase):
    def test_pressure_thresholds(self):
        self.assertEqual(evaluate_pressure(20,100,70,500)["pressure"],"normal")
        self.assertEqual(evaluate_pressure(90,100,70,500)["pressure"],"elevated")
        self.assertEqual(evaluate_pressure(90,600,70,500)["pressure"],"high")

class PortabilityTests(unittest.TestCase):
    def test_bundle_copies_open_files_and_skips_drm_containers(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)/"source";root.mkdir()
            (root/"notes.txt").write_text("Owned notes",encoding="utf-8")
            (root/"book.acsm").write_text("DRM fulfilment pointer",encoding="utf-8")
            report=inventory(str(root))
            self.assertEqual(report["copyable"],1)
            self.assertEqual(report["manual_export_required"],1)
            target=Path(tmp)/"portable.zip"
            result=export_portable_bundle(str(root),str(target))
            self.assertEqual(result["included"],1)
            with zipfile.ZipFile(target) as archive:
                self.assertIn("files/notes.txt",archive.namelist())
                self.assertNotIn("files/book.acsm",archive.namelist())

class BlindSignatureTests(unittest.TestCase):
    def test_blind_rsa_round_trip_and_hash_group(self):
        # Small RSA values keep the primitive test fast; production keys are 3072-bit.
        n,e,d=3233,17,2753
        message=b"BAST one-use attestation test"
        representative=_hash_to_group(message,n)
        self.assertGreater(representative,1)
        self.assertLess(representative,n)
        r=2
        blinded=representative*pow(r,e,n)%n
        blind_signature=pow(blinded,d,n)
        signature=blind_signature*pow(r,-1,n)%n
        self.assertEqual(pow(signature,e,n),representative)

if __name__=="__main__":
    unittest.main()


class DemoSiteTests(unittest.TestCase):
    def test_local_demo_includes_structured_offer_and_firewall_test_cases(self):
        demo = Path(__file__).resolve().parents[1] / "demo-site" / "index.html"
        html = demo.read_text(encoding="utf-8")
        self.assertIn('type="application/ld+json"', html)
        self.assertIn("BAST Demo Headphones", html)
        self.assertIn("history-spam", html)
        self.assertIn("popup", html)
        self.assertIn("copy-test", html)
