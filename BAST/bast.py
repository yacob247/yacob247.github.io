from __future__ import annotations

import argparse
import asyncio
import json
import sys
from pathlib import Path
from urllib.parse import urlparse

from bast_core.browser import GovernorOptions, run_managed_browser

def _print(value):
    print(json.dumps(value,indent=2,ensure_ascii=False,default=str))

def _browse(args, firewall: bool, monitor: bool):
    init_script=""
    initial=urlparse(args.url)
    allowed=set(args.allow_popup_origin or [])
    if firewall and initial.scheme in {"http","https"} and initial.netloc:
        allowed.add(f"{initial.scheme}://{initial.netloc}")
    if firewall:
        from tools.browser_firewall.policy import build_init_script,DEFAULT_POLICY
        init_script=build_init_script({**DEFAULT_POLICY,"history_limit_per_minute":args.history_limit},list(allowed))
    governor=None
    if monitor:
        governor=GovernorOptions(interval_seconds=args.interval,cpu_budget_percent=args.cpu_budget,
            heap_budget_mb=args.heap_budget_mb,auto_throttle=not args.no_throttle,auto_close=args.auto_close)
    asyncio.run(run_managed_browser(args.url,init_script=init_script,block_popups=firewall,
        allowed_popup_origins=allowed,governor=governor))

def build_parser():
    parser=argparse.ArgumentParser(prog="bast",description="BAST independent website tools — no browser extension required.")
    sub=parser.add_subparsers(dest="command",required=True)

    demo=sub.add_parser("demo",help="Start the local BAST demonstration website on 127.0.0.1.")
    demo.add_argument("--port",type=int,default=8765)
    demo.set_defaults(func=lambda a:_demo(a))

    browse=sub.add_parser("browse",help="Open an interactive managed Chromium window.")
    browse.add_argument("url");browse.add_argument("--firewall",action="store_true")
    browse.add_argument("--governor",action="store_true");browse.add_argument("--allow-popup-origin",action="append",default=[])
    browse.add_argument("--history-limit",type=int,default=20);browse.add_argument("--interval",type=float,default=2.0)
    browse.add_argument("--cpu-budget",type=float,default=70.0);browse.add_argument("--heap-budget-mb",type=float,default=500.0)
    browse.add_argument("--no-throttle",action="store_true");browse.add_argument("--auto-close",action="store_true")
    browse.set_defaults(func=lambda a:_browse(a,a.firewall,a.governor))

    resource=sub.add_parser("resource",help="Resource and tab-tax governor.")
    rs=resource.add_subparsers(dest="action",required=True)
    watch=rs.add_parser("watch");watch.add_argument("url");watch.add_argument("--interval",type=float,default=2.0)
    watch.add_argument("--cpu-budget",type=float,default=70.0);watch.add_argument("--heap-budget-mb",type=float,default=500.0)
    watch.add_argument("--no-throttle",action="store_true");watch.add_argument("--auto-close",action="store_true")
    watch.set_defaults(func=lambda a:_resource_watch(a))

    firewall=sub.add_parser("firewall",help="Browser behaviour firewall.")
    fs=firewall.add_subparsers(dest="action",required=True)
    fb=fs.add_parser("browse");fb.add_argument("url");fb.add_argument("--allow-popup-origin",action="append",default=[])
    fb.add_argument("--history-limit",type=int,default=20);fb.set_defaults(func=lambda a:_firewall_browse(a))

    cdn=sub.add_parser("cdn",help="CDN, TLS and bot-challenge diagnostics.")
    cs=cdn.add_subparsers(dest="action",required=True)
    cc=cs.add_parser("check");cc.add_argument("url");cc.add_argument("--output")
    cc.set_defaults(func=lambda a:_cdn_check(a))

    archive=sub.add_parser("archive",help="Local content-addressed archive and link resilience.")
    ars=archive.add_subparsers(dest="action",required=True)
    ac=ars.add_parser("capture");ac.add_argument("url");ac.add_argument("--rendered",action="store_true")
    ac.add_argument("--wait-ms",type=int,default=2500);ac.set_defaults(func=lambda a:_archive_capture(a))
    ab=ars.add_parser("browse");ab.add_argument("url");ab.add_argument("--wait-ms",type=int,default=1800)
    ab.set_defaults(func=lambda a:_archive_browse(a))
    al=ars.add_parser("list");al.add_argument("--url");al.set_defaults(func=lambda a:_archive_list(a))
    av=ars.add_parser("verify-links");av.add_argument("--snapshot-id",type=int);av.add_argument("--limit",type=int,default=100)
    av.set_defaults(func=lambda a:_archive_verify(a))
    ao=ars.add_parser("open");ao.add_argument("snapshot_id",type=int);ao.set_defaults(func=lambda a:_archive_open(a))
    ae=ars.add_parser("export");ae.add_argument("snapshot_id",type=int);ae.add_argument("--output",required=True)
    ae.set_defaults(func=lambda a:_archive_export(a))
    ar=ars.add_parser("recover");ar.add_argument("url");ar.set_defaults(func=lambda a:_archive_recover(a))

    portability=sub.add_parser("portability",help="Audit and package user-owned local files.")
    ps=portability.add_subparsers(dest="action",required=True)
    scan=ps.add_parser("scan");scan.add_argument("directory");scan.add_argument("--output")
    scan.set_defaults(func=lambda a:_portability_scan(a))
    pack=ps.add_parser("export");pack.add_argument("directory");pack.add_argument("--output",required=True)
    pack.set_defaults(func=lambda a:_portability_export(a))

    price=sub.add_parser("price",help="Price and offer integrity history.")
    prs=price.add_subparsers(dest="action",required=True)
    pc=prs.add_parser("capture");pc.add_argument("url");pc.add_argument("--selector");pc.add_argument("--terms",default="")
    pc.add_argument("--shipping",default="");pc.add_argument("--rendered",action="store_true")
    pc.add_argument("--wait-ms",type=int,default=2500);pc.set_defaults(func=lambda a:_price_capture(a))
    pw=prs.add_parser("watch");pw.add_argument("url");pw.add_argument("--selector");pw.add_argument("--terms",default="")
    pw.add_argument("--shipping",default="");pw.add_argument("--interval",type=int,default=30)
    pw.set_defaults(func=lambda a:_price_watch(a))
    ph=prs.add_parser("history");ph.add_argument("--url");ph.add_argument("--limit",type=int,default=100)
    ph.set_defaults(func=lambda a:_price_history(a))
    pcmp=prs.add_parser("compare");pcmp.add_argument("url");pcmp.set_defaults(func=lambda a:_price_compare(a))

    attest=sub.add_parser("attest",help="Experimental blind-signed one-use attestation protocol.")
    attest.add_argument("attest_args",nargs=argparse.REMAINDER);attest.set_defaults(func=lambda a:_attest(a))
    return parser

def _demo(args):
    from tools.demo_server.server import main as demo_main
    demo_main(args.port)

def _resource_watch(args):
    from tools.resource_governor.engine import watch
    watch(args.url,interval=args.interval,cpu_budget=args.cpu_budget,heap_budget_mb=args.heap_budget_mb,
          auto_throttle=not args.no_throttle,auto_close=args.auto_close)

def _firewall_browse(args):
    from tools.browser_firewall.runner import browse
    browse(args.url,allowed_popups=args.allow_popup_origin,history_limit=args.history_limit)

def _cdn_check(args):
    from tools.cdn_diagnostics.check import main
    main(args.url,args.output)

def _archive_capture(args):
    if args.rendered:
        from tools.archive_engine.rendered import capture_rendered
        result=capture_rendered(args.url,args.wait_ms)
    else:
        from tools.archive_engine.store import capture
        result=capture(args.url)
    _print(result)

def _archive_browse(args):
    from tools.archive_engine.watch import browse_and_archive
    browse_and_archive(args.url,args.wait_ms)

def _archive_list(args):
    from tools.archive_engine.store import list_snapshots
    _print(list_snapshots(args.url))

def _archive_verify(args):
    from tools.archive_engine.store import verify_links
    _print(verify_links(args.snapshot_id,args.limit))

def _archive_open(args):
    from tools.archive_engine.store import open_snapshot
    _print({"opened_file":str(open_snapshot(args.snapshot_id))})

def _archive_export(args):
    from tools.archive_engine.store import export_snapshot
    _print({"exported_file":str(export_snapshot(args.snapshot_id,args.output))})

def _archive_recover(args):
    from tools.archive_engine.store import recoveries
    _print({"matching_saved_snapshots":recoveries(args.url),"message":"Open a saved copy with: bast archive open SNAPSHOT_ID"})

def _portability_scan(args):
    from tools.portability_auditor.audit import inventory
    report=inventory(args.directory);_print(report)
    if args.output:
        Path(args.output).expanduser().write_text(json.dumps(report,indent=2,ensure_ascii=False)+"\n",encoding="utf-8")

def _portability_export(args):
    from tools.portability_auditor.audit import export_portable_bundle
    _print(export_portable_bundle(args.directory,args.output))

def _price_capture(args):
    if args.rendered:
        from tools.price_auditor.rendered import capture_rendered
        result=capture_rendered(args.url,args.selector,args.terms,args.shipping,args.wait_ms)
    else:
        from tools.price_auditor.engine import capture_price
        result=capture_price(args.url,args.selector,args.terms,args.shipping)
    _print(result)

def _price_watch(args):
    from tools.price_auditor.watch import watch_prices
    watch_prices(args.url,args.selector,args.terms,args.shipping,args.interval)

def _price_history(args):
    from tools.price_auditor.engine import history
    _print(history(args.url,args.limit))

def _price_compare(args):
    from tools.price_auditor.engine import compare_latest
    _print(compare_latest(args.url))

def _attest(args):
    from tools.attestation.issuer import main as attest_main
    attest_main(args.attest_args)

def main(argv=None):
    args=build_parser().parse_args(argv)
    try: args.func(args)
    except KeyboardInterrupt:
        print("\n[BAST] Stopped by user.",file=sys.stderr);return 130
    except Exception as exc:
        print(f"[BAST error] {exc}",file=sys.stderr);return 1
    return 0

if __name__=="__main__":
    raise SystemExit(main())
