"""Build docs/Pharmacy-Insights-Setup-Guide.pdf (step-by-step guide + fillable setup worksheet).

Edit REPORTS below when the PioneerRx report names are final, then run:
    python3 docs/build_guide.py
"""
import html
from pathlib import Path

from pypdf import PdfReader, PdfWriter
from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import inch
from reportlab.pdfgen import canvas
from reportlab.platypus import (
    KeepTogether, ListFlowable, ListItem, PageBreak, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle,
)

HERE = Path(__file__).parent
OUT = HERE / "Pharmacy-Insights-Setup-Guide.pdf"

# Report names come from the table in pioneer-reports/README.md (single source of truth).
def load_reports():
    md = (HERE.parent / "pioneer-reports" / "README.md").read_text()
    final = "Status: final" in md
    rows, in_table = [], False
    for line in md.splitlines():
        if line.startswith("| Saved report"):
            in_table = True
            continue
        if in_table:
            if not line.startswith("|"):
                break
            cells = [html.escape(c.strip().strip("`"), quote=False) for c in line.strip("|").split("|")]
            if set(cells[0]) <= set("-: "):
                continue
            rows.append({"rpx": cells[0], "file": cells[1].replace("[CODE]", "{CODE}"),
                         "cadence": cells[2], "time": cells[3], "feeds": cells[4]})
    if not rows:
        raise SystemExit("No reports table found in pioneer-reports/README.md")
    return rows, final


REPORTS, NAMES_FINAL = load_reports()

BRAND = colors.HexColor("#E8571A")
INK = colors.HexColor("#1F2933")
MUTED = colors.HexColor("#6B7280")
LINE = colors.HexColor("#E5E7EB")
SOFT = colors.HexColor("#FFF4EE")

base = ParagraphStyle("base", fontName="Helvetica", fontSize=10, leading=14, textColor=INK, alignment=TA_LEFT)
small = ParagraphStyle("small", parent=base, fontSize=8.5, leading=11.5, textColor=MUTED)
h1 = ParagraphStyle("h1", parent=base, fontName="Helvetica-Bold", fontSize=16, leading=20, spaceBefore=4, spaceAfter=6)
h2 = ParagraphStyle("h2", parent=base, fontName="Helvetica-Bold", fontSize=11.5, leading=15, spaceBefore=10, spaceAfter=4, keepWithNext=1)
kicker = ParagraphStyle("kicker", parent=base, fontName="Helvetica-Bold", fontSize=8, leading=10, textColor=BRAND)
code = ParagraphStyle("code", parent=base, fontName="Courier", fontSize=9, leading=12, backColor=colors.HexColor("#F3F4F6"),
                      borderPadding=(4, 6, 4, 6), spaceBefore=4, spaceAfter=6)
cell = ParagraphStyle("cell", parent=base, fontSize=9, leading=12)
cellb = ParagraphStyle("cellb", parent=cell, fontName="Helvetica-Bold")


def P(t, s=base):
    return Paragraph(t, s)


def bullets(items, style=base):
    return ListFlowable([ListItem(P(i, style), leftIndent=12) for i in items], bulletType="bullet", start="•",
                        leftIndent=12, bulletFontSize=9, bulletColor=MUTED)


def steps(items):
    return ListFlowable([ListItem(P(i), leftIndent=16) for i in items], bulletType="1", leftIndent=16,
                        bulletFontName="Helvetica-Bold", bulletColor=BRAND, bulletFontSize=10)


def table(rows, widths, head=True):
    data = [[P(c, cellb if (head and r == 0) else cell) for c in row] for r, row in enumerate(rows)]
    t = Table(data, colWidths=widths, repeatRows=1 if head else 0)
    t.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LINEBELOW", (0, 0), (-1, -1), 0.5, LINE),
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#F9FAFB") if head else colors.white),
        ("TOPPADDING", (0, 0), (-1, -1), 5), ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
        ("LEFTPADDING", (0, 0), (-1, -1), 5), ("RIGHTPADDING", (0, 0), (-1, -1), 5),
    ]))
    return t


def callout(text):
    t = Table([[P(text, cell)]], colWidths=[6.5 * inch])
    t.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, -1), SOFT), ("LINEBEFORE", (0, 0), (0, -1), 3, BRAND),
                           ("LEFTPADDING", (0, 0), (-1, -1), 10), ("TOPPADDING", (0, 0), (-1, -1), 7),
                           ("BOTTOMPADDING", (0, 0), (-1, -1), 7)]))
    return t


def part(n, title, minutes):
    # keepWithNext on the heading so a part never starts at the bottom of a page
    k = P(f"PART {n} · ABOUT {minutes} MIN", ParagraphStyle("k2", parent=kicker, keepWithNext=1))
    t = P(title, ParagraphStyle("h1k", parent=h1, keepWithNext=1))
    return [Spacer(1, 6), k, t]


def on_page(c: canvas.Canvas, doc):
    c.saveState()
    c.setFillColor(BRAND)
    c.rect(0, letter[1] - 6, letter[0], 6, fill=1, stroke=0)
    c.setFont("Helvetica", 8)
    c.setFillColor(MUTED)
    c.drawString(inch, 0.55 * inch, "Pharmacy Insights · Setup Guide")
    c.drawRightString(letter[0] - inch, 0.55 * inch, f"Page {doc.page}")
    c.restoreState()


def build_guide(path: Path):
    s = []
    # ---- cover
    s += [Spacer(1, 0.15 * inch), P("PHARMACY INSIGHTS", kicker),
          P("Build your own pharmacy dashboard with Claude Code",
            ParagraphStyle("t", parent=h1, fontSize=24, leading=29)),
          Spacer(1, 6),
          P("A step-by-step guide for independent pharmacies on PioneerRx. You'll end with a private dashboard you own, "
            "fed automatically by your PioneerRx reports, with summary emails to your team.", base),
          Spacer(1, 8)]
    s.append(table([
        ["Stage", "What you get", "Time"],
        ["A. See it run", "The dashboard on demo data, on your computer", "15 min"],
        ["B. Make it yours", "Your name, stores, in-house plan, brand color", "10 min"],
        ["C. Database &amp; history", "Your own secure database, staff logins, a year of history, monthly costs", "30 min"],
        ["D. Go live", "Hosted on Vercel at your own web address", "10 min"],
        ["E. Reports in", "PioneerRx emails reports; the app saves them", "25 min"],
        ["F. Reports out", "Daily / weekly / monthly summaries to your team", "5 min"],
    ], [1.4 * inch, 4.1 * inch, 1.0 * inch]))
    s += [Spacer(1, 4), P("What's in the dashboard", h2), bullets([
        "<b>Dashboard</b> — revenue, gross profit, Rx count, compound profit and margin, non-PBM profit share, negative claims, payer tiers, top compounds, payer leaderboard.",
        "<b>Growth &amp; Compounding</b> — Rx per open day vs. your 3-month trend, growing and declining prescribers, new referrals, compounding categories, outlier feed.",
        "<b>Batch Planner</b> — 13-week velocity per formula, batch / watch / make-to-order, batch sizes capped by BUD.",
        "<b>Monthly P&amp;L</b> and <b>Costs</b> — gross profit minus the labor and operating expenses you enter monthly.",
        "<b>Import</b> and <b>Email</b> — upload or auto-receive PioneerRx reports; scheduled summary emails.",
    ])]
    s += [P("What you need before starting", h2), table([
        ["Account", "Used for", "Cost"],
        ["Claude (Pro or Max) with Claude Code", "Building and changing the app by describing what you want", "Your Claude plan"],
        ["GitHub", "Stores your copy of the code", "Free"],
        ["Supabase", "Your database and staff logins", "Free tier to start"],
        ["Vercel", "Hosts the app and runs the email schedule", "Free tier to start"],
        ["Resend (Part E/F only)", "Receives PioneerRx emails, sends summaries", "Free tier to start"],
        ["PioneerRx admin access", "Importing and scheduling reports", "—"],
    ], [2.2 * inch, 3.3 * inch, 1.0 * inch])]
    s += [Spacer(1, 8), callout("<b>Tip:</b> fill in the <b>Setup Worksheet</b> on the last page as you go. "
                                "Keep passwords and secret keys in a password manager, not on the worksheet.")]

    # ---- Part A
    s += part("A", "See it run on demo data", 15)
    s += [steps([
        "Install <b>Node.js</b> (LTS version) from nodejs.org.",
        "Install <b>Claude Code</b> from claude.com/claude-code and sign in with your Claude account.",
        "Get the code: open <b>github.com/PharmCode90/pharmacy-insights</b> and click <b>Use this template → Create a new repository</b> "
        "(make it <b>Private</b>). Then download it to your computer, or ask Claude Code to clone it.",
        "Open the folder in Claude Code and type: <i>“Install everything and run the app locally.”</i>",
        "Open the address it gives you (usually http://localhost:5173). Everything you see is fake data.",
    ])]
    s.append(callout("Click through every page now. Demo mode is also what you use for screenshots and demos — "
                     "never show real exports to anyone outside the pharmacy."))

    # ---- Part B
    s += part("B", "Make it yours", 10)
    s += [P("All settings live in one file. In Claude Code, type: <i>“Copy .env.example to .env and help me fill it in.”</i> "
            "Then answer its questions using your worksheet."), Spacer(1, 4)]
    s.append(table([
        ["Setting", "What to enter", "Example"],
        ["VITE_PHARMACY_NAME", "Name shown on the app and emails", "Main Street Pharmacy"],
        ["VITE_LOCATIONS", "Store names, comma-separated", "Downtown,Northside"],
        ["VITE_STORE_CODES", "Code in your report file names = store", "DT=Downtown,NS=Northside"],
        ["VITE_IN_HOUSE_BINS", "Your in-house BIN if you know it — you'll confirm it in Part C", "999999"],
        ["VITE_BRAND_COLOR", "Your brand color (hex)", "#E8571A"],
    ], [1.75 * inch, 2.6 * inch, 2.15 * inch]))
    s += [
          Spacer(1, 4), P("Restart the app (<i>“restart the app”</i>) and confirm your name and stores appear.", small)]

    # ---- Part C
    s += part("C", "Database, history and costs", 30)
    s += [steps([
        "Create a free project at <b>supabase.com</b>. Pick the US region closest to you. Save the database password in your password manager.",
        "In Supabase open <b>SQL Editor</b>, paste the contents of <font face='Courier'>supabase/migrations/0001_core.sql</font>, and click <b>Run</b>. "
        "Repeat with <font face='Courier'>0002_email.sql</font>.",
        "Go to <b>Settings → API</b>. Copy the <b>Project URL</b> and the <b>anon public</b> key into your .env "
        "(<font face='Courier'>VITE_SUPABASE_URL</font>, <font face='Courier'>VITE_SUPABASE_ANON_KEY</font>).",
        "Go to <b>Authentication → Sign In / Providers</b> and turn <b>off</b> “Allow new users to sign up”. "
        "Then <b>Authentication → Users → Add user</b> for each staff member.",
        "Restart the app. The <b>Demo data</b> badge disappears and you'll see a sign-in screen.",
    ])]
    s.append(callout("<b>Never</b> put the <b>service_role</b> key in a VITE_ setting or share it — it bypasses all security. "
                     "It only goes into Vercel in Part E."))
    sub_ = ParagraphStyle("subc", parent=base, fontName="Helvetica-Bold", spaceBefore=8, spaceAfter=2, keepWithNext=1)
    s += [P("Import the PioneerRx report designs (once)", sub_), steps([
        "In PioneerRx, go to <b>System → Report Design</b>.",
        "On the bottom bar, click <b>Import</b> and choose <b>Rx Analytics.rpx</b>. Click <b>Save</b>.",
        "Import <b>Retail Analytics.rpx</b> the same way and click <b>Save</b>.",
    ])]
    s += [P("Load a year of history (once)", sub_),
          P("Growth trends and the batch planner need history; daily emails only carry the last week."), steps([
        "<b>Rx:</b> <b>Rx</b> tab → <b>Search</b> (binoculars) → set the dates to the <b>last 13 months</b> → Search → run the "
        "<b>Rx Analytics</b> report → export to <b>Excel</b>. Do this once per store.",
        "In the app's <b>Import</b> page choose <b>Rx transactions</b>, pick the store, upload the file, and click <b>Save</b>. "
        "Large files take a minute.",
        "<b>Retail (optional):</b> <b>Sales</b> tab → <b>Search</b> → one calendar month at a time → <b>Retail Analytics</b> → Excel. "
        "On the Import page choose <b>OTC sales</b>, set the same From/To dates, and upload. Skip it to start OTC from this month.",
    ])]
    s += [P("Confirm your in-house BIN", sub_),
          P("After the Rx upload, the Import page shows a <b>BIN review</b>: every BIN with its payer names and claim counts. "
            "Decide which BIN(s) are your in-house accounts and tell Claude Code: <i>“Set my in-house BINs to …”</i>. "
            "Every claim on those BINs counts as <b>In-House</b>. (Or ask Claude Code <i>“Show me the BINs in my Rx export”</i>.)")]
    s += [P("Enter monthly costs", sub_),
          P("Open the <b>Costs</b> page and enter each store's labor (pharmacist, technician, benefits/taxes, other) and operating "
            "expenses for each past month, from payroll and QuickBooks. Repeat on the first of every month — it takes two minutes. "
            "Drug costs are already in the reports; don't include them.")]

    # ---- Part D
    s += part("D", "Go live on the web", 10)
    s += [steps([
        "In Claude Code: <i>“Commit everything and push to GitHub.”</i> (Your .env is never uploaded — that's on purpose.)",
        "At <b>vercel.com</b>, choose <b>Add New → Project</b>, import your GitHub repository, and keep the default settings.",
        "Under <b>Environment Variables</b>, add every VITE_ line from your .env.",
        "Click <b>Deploy</b>. In about a minute you'll get a web address. Sign in with a staff account to check it.",
    ])]
    s.append(P("From now on, every change you push to GitHub goes live automatically.", small))

    # ---- Part E
    s += part("E", "Have PioneerRx send reports automatically", 25)
    s += [P("1. Set up Resend", h2), steps([
        "Create an account at <b>resend.com</b>. Under <b>Domains</b>, add a subdomain you own (e.g. reports.yourpharmacy.com) "
        "and add the DNS records it shows (your web/IT person can help).",
        "Under <b>Receiving</b>, copy your receiving address — something like <font face='Courier'>pioneer@abc123.resend.app</font>.",
        "Under <b>Webhooks</b>, add <font face='Courier'>https://YOUR-APP.vercel.app/api/inbound</font> for the event "
        "<b>email.received</b>. Copy the signing secret.",
        "Under <b>API Keys</b>, create a key.",
    ])]
    s += [P("2. Add the server settings in Vercel", h2),
          P("Vercel → your project → <b>Settings → Environment Variables</b>. Add these, then <b>Redeploy</b>:")]
    s.append(table([
        ["Name", "Value"],
        ["SUPABASE_SERVICE_ROLE_KEY", "Supabase → Settings → API → service_role"],
        ["RESEND_API_KEY", "Resend API key"],
        ["RESEND_WEBHOOK_SECRET", "Webhook signing secret"],
        ["REPORT_FROM_EMAIL", "e.g. Pharmacy Insights &lt;reports@reports.yourpharmacy.com&gt;"],
        ["INBOUND_ALLOWED_SENDERS", "Address PioneerRx sends from (see tip below)"],
        ["CRON_SECRET", "Any long random string"],
        ["APP_URL", "Your Vercel web address (adds a link to emails)"],
    ], [2.3 * inch, 4.2 * inch]))
    s += [Spacer(1, 6), callout("<b>Don't know PioneerRx's sender address?</b> Put your own domain (e.g. @yourpharmacy.com), "
                                "send one test report, then open the app's <b>Email</b> page — the log shows the rejected sender. Copy it in.")]

    rows = [["Saved report", "Email attachment name", "Schedule", "Feeds"]]
    for r in REPORTS:
        rows.append([r["rpx"], r["file"].replace("{CODE}", "<b>[CODE]</b>"), f'{r["cadence"]}<br/><font color="#6B7280">{r["time"]}</font>', r["feeds"]])
    s.append(KeepTogether([
        P("3. Schedule the PioneerRx reports", h2),
        P("Each store emails two reports to your Resend receiving address every day:"),
        Spacer(1, 4),
        table(rows, [1.4 * inch, 1.8 * inch, 1.8 * inch, 1.5 * inch]),
    ]))
    if not NAMES_FINAL:
        s.append(P("Report names are being finalized; your copy of the code includes the current list in "
                   "<font face='Courier'>pioneer-reports/README.md</font>.", small))

    sub = ParagraphStyle("sub", parent=base, fontName="Helvetica-Bold", spaceBefore=8, spaceAfter=2, keepWithNext=1)
    s.append(P("You imported the report designs in Part C. Now save a search for each and schedule it.", base))
    s += [P("Rx Analytics: saved search + schedule", sub), steps([
        "Go to the <b>Rx</b> tab → <b>Search</b> (binoculars icon).",
        "Set the date range to <b>last 7 days</b> and click <b>Search</b>.",
        "Click <b>Save Search</b> and title it <b>Rx Analytics</b>.",
        "Link the <b>Rx Analytics</b> report so it runs with the search.",
        "Add a <b>scheduled report</b>: daily, Excel (.xlsx), emailed to your Resend receiving address. "
        "Name the file or subject with your store code, e.g. <b>[CODE] Rx Analytics</b>.",
    ])]
    s += [P("Retail Analytics: same steps under the Sales tab", sub), steps([
        "Go to the <b>Sales</b> tab → <b>Search</b> (binoculars icon).",
        "Set the date range to <b>month to date</b>, then <b>Save Search</b> titled <b>Retail Analytics</b>.",
        "Link the <b>Retail Analytics</b> report and add a daily scheduled report the same way: Excel, "
        "store code in the name, emailed to your receiving address.",
    ])]
    s += [Spacer(1, 4), callout(
        "<b>Rename for your store.</b> The emailed file takes the name of the report/schedule, and the app tells "
        "stores apart by the code in that name. Name each one with your store code in front — e.g. "
        "<b>DT Rx Analytics</b> and <b>DT Retail Analytics</b> for a store coded DT. Keep the words "
        "<b>Rx</b> or <b>Retail</b> in the name, and don't change the report's columns. "
        "If a file arrives without a code, the Email page logs it as <i>skipped — no store code</i>."),
          Spacer(1, 4), callout(
        "<b>Where to send the email.</b> Best: straight to your Resend receiving address. "
        "If you'd rather it land in a mailbox first (your own or a dedicated reports address), set that mailbox to "
        "<b>auto-forward</b> these emails to the receiving address. <b>Don't use Incoming Documents</b> — "
        "the data can't be pulled back out of it."),
          Spacer(1, 4), bullets([
        "Repeat both for each store, each with its own store code.",
        "<b>[CODE]</b> is your store code from VITE_STORE_CODES. Files without a code are skipped and logged.",
        "Send as <b>Excel (.xlsx)</b>. PDFs are ignored.",
        "The Rx search re-sends the last 7 days every day, so cost corrections after pharmacist precheck flow in "
        "automatically. Rows are updated, never duplicated.",
    ])]
    s += [P("4. Check it worked", h2),
          P("The next morning, open the <b>Email</b> page. Each report should show <b>success</b> with a row count. "
            "<b>skipped</b> tells you why (unknown sender, no store code, wrong layout).")]

    # ---- Part F
    s += part("F", "Send summary reports to your team", 5)
    s += [steps([
        "Open the <b>Email</b> page and add each person's email.",
        "Tick <b>Daily</b>, <b>Weekly</b> and/or <b>Monthly</b> for each person.",
        "Click <b>Send test</b> next to your own address and check your inbox.",
    ])]
    s.append(table([
        ["Report", "When it arrives", "What's in it"],
        ["Daily snapshot", "Tue-Sat, ~6:30 am Central", "Prior day by store: Rx, profit, margin, payer tiers"],
        ["Weekly summary", "Monday, ~6:45 am", "Last Mon-Sun + payers to watch, top compounds"],
        ["Monthly report", "2nd of month, ~7:15 am", "Last month + growth, new referrals, declining prescribers"],
    ], [1.4 * inch, 1.8 * inch, 3.3 * inch]))
    s.append(P("Emails contain totals only — never patient IDs or Rx numbers.", small))

    # ---- Part G
    s += [Spacer(1, 6), P("KEEP GOING", ParagraphStyle("k2", parent=kicker, keepWithNext=1)), P("Changing the app with Claude Code", h1),
          P("You don't edit code. Open the folder in Claude Code and describe what you want. It already knows the business "
            "rules (reversals, payer tiers, precheck timing) from the CLAUDE.md file. Some examples:"), Spacer(1, 4)]
    s.append(bullets([
        "<i>“Add a page that ranks drugs by profit per Rx, with the same filters as the dashboard.”</i>",
        "<i>“Our OTC export calls the cost column ‘Unit Cost’. Make the parser accept it and add a test.”</i>",
        "<i>“Flag any payer whose negative-claim rate is over 10% this month.”</i>",
        "<i>“Add our third store, code EW, named Eastway.”</i>",
        "<i>“Make the daily email include yesterday's top 5 compounds.”</i>",
    ]))
    s += [Spacer(1, 4), P("After each change, say <i>“run the tests, then commit and push.”</i> Vercel publishes it within a minute.")]

    s += [P("Troubleshooting", h2)]
    s.append(table([
        ["What you see", "Fix"],
        ["“Demo data” badge after adding Supabase", "Restart the app; check both VITE_SUPABASE_ lines in .env (and in Vercel)."],
        ["In-House tier looks wrong", "Review the BIN list (Import page or “show me the BINs”) and fix VITE_IN_HOUSE_BINS."],
        ["Can't sign in", "Add the user in Supabase → Authentication → Users. Sign-ups are off by design."],
        ["Email page: skipped — sender not allowed", "Copy the sender into INBOUND_ALLOWED_SENDERS in Vercel, then Redeploy."],
        ["Email page: skipped — no store code", "Rename the scheduled file or subject to include your store code."],
        ["Email page: 0 rows parsed", "The report layout changed. Re-import the .rpx, or ask Claude Code to adjust the parser."],
        ["No summary emails", "Check recipients are ticked and active; check REPORT_FROM_EMAIL uses your verified Resend domain."],
        ["Compound profit looks too high", "Compounds show $0 cost until pharmacist precheck; the next report corrects them."],
    ], [2.4 * inch, 4.1 * inch]))
    s += [P("Privacy", h2), bullets([
        "The PioneerRx reports are de-identified. Don't add names, DOB, address or insurance member IDs to them.",
        "Keep sign-ups off, keep your repository private, and never commit your .env file.",
        "Confirm once with your compliance contact that the de-identified Rx report fits your policies.",
    ])]

    # Keep each section kicker + title + the first block on the same page (no orphaned headings).
    glued, i = [], 0
    while i < len(s):
        f = s[i]
        if isinstance(f, Paragraph) and f.style.name == "k2":
            glued.append(KeepTogether(s[i:i + 3]))
            i += 3
        else:
            glued.append(f)
            i += 1
    s = glued

    doc = SimpleDocTemplate(str(path), pagesize=letter, leftMargin=inch, rightMargin=inch, topMargin=0.8 * inch,
                            bottomMargin=0.85 * inch, title="Pharmacy Insights — Setup Guide", author="Pharmacy Insights")
    doc.build(s, onFirstPage=on_page, onLaterPages=on_page)


def build_worksheet(path: Path):
    """One fillable page."""
    c = canvas.Canvas(str(path), pagesize=letter)
    W, H = letter
    form = c.acroForm
    c.setFillColor(BRAND)
    c.rect(0, H - 6, W, 6, fill=1, stroke=0)
    x0 = inch
    y = H - 0.9 * inch
    c.setFont("Helvetica-Bold", 8); c.setFillColor(BRAND); c.drawString(x0, y, "FILL IN AS YOU GO")
    y -= 20
    c.setFont("Helvetica-Bold", 16); c.setFillColor(INK); c.drawString(x0, y, "Setup Worksheet")
    y -= 14
    c.setFont("Helvetica", 8.5); c.setFillColor(MUTED)
    c.drawString(x0, y, "Type directly into this PDF. Do not write passwords or secret keys here.")

    fstyle = dict(borderColor=LINE, fillColor=colors.white, textColor=INK, fontName="Helvetica", fontSize=9, borderWidth=0.8)

    def label(text, x, yy):
        c.setFont("Helvetica", 7.5); c.setFillColor(MUTED); c.drawString(x, yy, text.upper())

    def field(name, x, yy, w, h=16, tip=""):
        form.textfield(name=name, tooltip=tip or name, x=x, y=yy, width=w, height=h, **fstyle)

    def section(title, yy):
        c.setFont("Helvetica-Bold", 10.5); c.setFillColor(INK); c.drawString(x0, yy, title)
        c.setStrokeColor(LINE); c.line(x0, yy - 4, W - inch, yy - 4)

    full = W - 2 * inch
    half = (full - 12) / 2

    y -= 28; section("Pharmacy", y)
    y -= 22; label("Pharmacy name (VITE_PHARMACY_NAME)", x0, y); label("Brand color (hex)", x0 + half + 12, y)
    y -= 19; field("pharmacy_name", x0, y, half); field("brand_color", x0 + half + 12, y, half)
    y -= 18; label("In-house BIN(s) — confirmed", x0, y); label("In-house plan name(s), for reference", x0 + half + 12, y)
    y -= 19; field("in_house_bins", x0, y, half); field("in_house_plan_names", x0 + half + 12, y, half)

    y -= 26; section("Stores", y)
    cols = [("Store name", 2.4 * inch), ("Store code (in file names)", 1.6 * inch), ("PioneerRx reports scheduled?", 2.5 * inch)]
    y -= 20
    xx = x0
    for t, w in cols:
        label(t, xx, y); xx += w
    for i in range(1, 4):
        y -= 21
        field(f"store_{i}_name", x0, y, 2.3 * inch)
        field(f"store_{i}_code", x0 + 2.4 * inch, y, 1.5 * inch)
        xx = x0 + 4.0 * inch
        for j, r in enumerate(REPORTS):
            form.checkbox(name=f"store_{i}_report_{j}", tooltip=f"Store {i}: {r['rpx']} scheduled", x=xx, y=y + 1, size=12,
                          borderColor=MUTED, fillColor=colors.white, buttonStyle="check", borderWidth=0.8)
            c.setFont("Helvetica", 8); c.setFillColor(INK)
            c.drawString(xx + 16, y + 4, r["rpx"].replace(".rpx", ""))
            xx += 1.2 * inch

    y -= 28; section("Accounts (addresses only — no passwords)", y)
    pairs = [("GitHub repository URL", "github_repo"), ("Supabase project URL", "supabase_url"),
             ("App web address (Vercel)", "app_url"), ("Resend receiving address", "resend_inbound"),
             ("Reports sent from (REPORT_FROM_EMAIL)", "report_from"), ("PioneerRx sender address", "pioneer_sender")]
    for k in range(0, len(pairs), 2):
        y -= 20
        label(pairs[k][0], x0, y); label(pairs[k + 1][0], x0 + half + 12, y)
        y -= 19
        field(pairs[k][1], x0, y, half); field(pairs[k + 1][1], x0 + half + 12, y, half)

    y -= 26; section("Summary email recipients", y)
    y -= 20
    label("Email", x0, y); label("Daily", x0 + 3.9 * inch, y); label("Weekly", x0 + 4.6 * inch, y); label("Monthly", x0 + 5.35 * inch, y)
    for i in range(1, 6):
        y -= 21
        field(f"recipient_{i}", x0, y, 3.7 * inch)
        for k, xo in (("daily", 3.95), ("weekly", 4.65), ("monthly", 5.4)):
            form.checkbox(name=f"recipient_{i}_{k}", tooltip=f"Recipient {i} {k}", x=x0 + xo * inch, y=y + 1, size=12,
                          borderColor=MUTED, fillColor=colors.white, buttonStyle="check", borderWidth=0.8)

    y -= 28; section("Done checklist", y)
    checks = ["A. Demo runs locally", "B. .env filled in", "C. Database, history, BIN, costs", "D. Live on Vercel",
              "E. First emailed report = success", "F. Test summary email received"]
    y -= 6
    for i, t in enumerate(checks):
        col, row = i % 2, i // 2
        xx = x0 + col * (half + 12)
        yy = y - 18 - row * 18
        form.checkbox(name=f"done_{i}", tooltip=t, x=xx, y=yy, size=12, borderColor=MUTED, fillColor=colors.white,
                      buttonStyle="check", borderWidth=0.8)
        c.setFont("Helvetica", 9); c.setFillColor(INK); c.drawString(xx + 18, yy + 3, t)

    c.setFont("Helvetica", 8); c.setFillColor(MUTED)
    c.drawString(inch, 0.55 * inch, "Pharmacy Insights · Setup Guide")
    c.drawRightString(W - inch, 0.55 * inch, "Worksheet")
    c.save()


if __name__ == "__main__":
    tmp_g, tmp_w = HERE / "_guide.pdf", HERE / "_worksheet.pdf"
    build_guide(tmp_g)
    build_worksheet(tmp_w)
    w = PdfWriter()
    w.append(PdfReader(str(tmp_g)))
    w.append(PdfReader(str(tmp_w)))
    w.add_metadata({"/Title": "Pharmacy Insights — Setup Guide"})
    with open(OUT, "wb") as f:
        w.write(f)
    tmp_g.unlink(); tmp_w.unlink()
    print(f"wrote {OUT} ({len(PdfReader(str(OUT)).pages)} pages, {len(PdfReader(str(OUT)).get_fields() or {})} fields)")
