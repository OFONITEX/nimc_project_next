const fs = require('fs');

const targetPath = 'C:\\Users\\REG\\Downloads\\nimc_project (2)\\nimc_project\\src\\index.js';
let content = fs.readFileSync(targetPath, 'utf8');

// Build the complete new HTML document
const newHtml = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=5.0">
    <title>OFONITECH SOLUTIONZ — Official Developer API Documentation</title>
    <meta name="description" content="Production-grade Identity Verification APIs by OFONITECH SOLUTIONZ. Real-time NIN, BVN, Phone, IPE Clearance, and NIN Validation for myninverify.com.">
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800;900&family=JetBrains+Mono:wght@400;500;600;700&display=swap" rel="stylesheet">
    <style>
        :root {
            --bg-page: #0b0f19;
            --bg-card: #111827;
            --bg-card-subtle: #162032;
            --bg-input: #0e1526;
            --border-color: #1f293d;
            --border-accent: #059669;
            --text-main: #f1f5f9;
            --text-muted: #94a3b8;
            --text-dim: #64748b;
            --emerald-500: #10b981;
            --emerald-400: #34d399;
            --emerald-600: #059669;
            --emerald-gradient: linear-gradient(135deg, #059669 0%, #047857 50%, #064e3b 100%);
            --header-gradient: linear-gradient(135deg, #064e3b 0%, #0f172a 60%, #020617 100%);
            --blue-500: #3b82f6;
            --blue-400: #60a5fa;
            --amber-500: #f59e0b;
            --purple-500: #a855f7;
            --purple-400: #c084fc;
            --rose-500: #f43f5e;
            --rose-400: #fb7185;
            --teal-400: #2dd4bf;
            --font-sans: 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif;
            --font-mono: 'JetBrains Mono', ui-monospace, Menlo, Consolas, monospace;
        }

        * { box-sizing: border-box; margin: 0; padding: 0; }
        html, body {
            width: 100%;
            min-height: 100vh;
            background-color: var(--bg-page);
            color: var(--text-main);
            font-family: var(--font-sans);
            font-size: 14px;
            line-height: 1.6;
            -webkit-font-smoothing: antialiased;
        }

        a { color: var(--emerald-400); text-decoration: none; transition: color 0.15s; }
        a:hover { color: #6ee7b7; text-decoration: underline; }

        .container {
            width: 100%;
            max-width: 1080px;
            margin: 0 auto;
            padding: 0 16px;
        }

        /* Top Navbar */
        .top-nav {
            position: sticky;
            top: 0;
            z-index: 50;
            background: rgba(17, 24, 39, 0.95);
            backdrop-filter: blur(12px);
            border-bottom: 1px solid var(--border-color);
            padding: 12px 0;
        }
        .nav-inner {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            flex-wrap: wrap;
        }
        .brand-badge {
            display: inline-flex;
            align-items: center;
            gap: 10px;
        }
        .brand-logo-icon {
            width: 36px;
            height: 36px;
            border-radius: 9px;
            background: var(--emerald-gradient);
            color: #fff;
            display: flex;
            align-items: center;
            justify-content: center;
            font-weight: 900;
            font-size: 16px;
            box-shadow: 0 4px 12px rgba(5, 150, 105, 0.35);
        }
        .brand-title-wrap {
            display: flex;
            flex-direction: column;
        }
        .brand-name {
            font-size: 13px;
            font-weight: 800;
            letter-spacing: 0.05em;
            color: var(--text-main);
            text-transform: uppercase;
        }
        .brand-sub {
            font-size: 11px;
            color: var(--emerald-400);
            font-weight: 600;
        }
        .nav-actions {
            display: flex;
            align-items: center;
            gap: 8px;
        }
        .btn {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 6px;
            padding: 8px 14px;
            border-radius: 8px;
            font-size: 12px;
            font-weight: 700;
            cursor: pointer;
            border: 1px solid transparent;
            transition: all 0.15s ease;
            text-decoration: none !important;
            white-space: nowrap;
        }
        .btn-emerald {
            background: #059669;
            color: #ffffff !important;
            box-shadow: 0 2px 8px rgba(5, 150, 105, 0.3);
        }
        .btn-emerald:hover { background: #047857; }
        .btn-outline {
            background: var(--bg-card-subtle);
            border-color: var(--border-color);
            color: var(--text-main);
        }
        .btn-outline:hover {
            border-color: var(--emerald-500);
            color: var(--emerald-400);
        }
        .btn-sm { padding: 6px 11px; font-size: 11px; }

        /* HERO HEADER */
        .hero {
            background: var(--header-gradient);
            border: 1px solid var(--border-color);
            border-radius: 16px;
            padding: 26px 22px;
            margin: 20px 0 18px;
            box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35);
            color: #ffffff;
            position: relative;
            overflow: hidden;
        }
        .hero::before {
            content: '';
            position: absolute;
            top: -50%;
            right: -20%;
            width: 320px;
            height: 320px;
            background: radial-gradient(circle, rgba(16, 185, 129, 0.22) 0%, transparent 70%);
            border-radius: 50%;
            pointer-events: none;
        }
        .hero-tag {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            background: rgba(16, 185, 129, 0.18);
            border: 1px solid rgba(52, 211, 153, 0.35);
            color: #34d399;
            padding: 4px 11px;
            border-radius: 20px;
            font-size: 10px;
            font-weight: 800;
            text-transform: uppercase;
            letter-spacing: 0.08em;
            margin-bottom: 12px;
        }
        .hero h1 {
            font-size: 26px;
            font-weight: 900;
            line-height: 1.25;
            letter-spacing: -0.02em;
            margin-bottom: 8px;
            color: #ffffff;
            text-transform: uppercase;
        }
        .hero-sub {
            font-size: 13px;
            color: #d1fae5;
            line-height: 1.6;
            max-width: 760px;
            margin-bottom: 16px;
        }
        .hero-meta {
            display: flex;
            align-items: center;
            gap: 12px;
            flex-wrap: wrap;
            font-size: 11px;
            color: #a7f3d0;
            font-weight: 600;
        }
        .meta-pill {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            background: rgba(0, 0, 0, 0.3);
            padding: 5px 12px;
            border-radius: 6px;
            border: 1px solid rgba(255, 255, 255, 0.12);
        }
        .live-dot {
            width: 8px;
            height: 8px;
            border-radius: 50%;
            background: #34d399;
            box-shadow: 0 0 8px #34d399;
            display: inline-block;
        }
        .dot-red {
            background: #f43f5e;
            box-shadow: 0 0 8px #f43f5e;
        }

        /* CARD BASE */
        .card {
            background: var(--bg-card);
            border: 1px solid var(--border-color);
            border-radius: 14px;
            padding: 20px;
            margin-bottom: 20px;
        }
        .card-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 10px;
            margin-bottom: 16px;
            padding-bottom: 12px;
            border-bottom: 1px solid var(--border-color);
            flex-wrap: wrap;
        }
        .card-title-wrap {
            display: flex;
            flex-direction: column;
        }
        .card-eyebrow {
            font-size: 10px;
            font-weight: 800;
            color: var(--emerald-400);
            text-transform: uppercase;
            letter-spacing: 0.06em;
            display: flex;
            align-items: center;
            gap: 6px;
        }
        .card-title {
            font-size: 17px;
            font-weight: 800;
            color: var(--text-main);
        }

        /* ── DEVELOPER ACCOUNT STATS BAR (SCREENSHOT 1: ADMIN-ONLY) ── */
        .api-overview-grid {
            display: grid;
            grid-template-columns: repeat(5, 1fr);
            gap: 12px;
            margin-top: 6px;
        }
        @media (max-width: 860px) {
            .api-overview-grid {
                grid-template-columns: repeat(3, 1fr);
            }
        }
        @media (max-width: 520px) {
            .api-overview-grid {
                grid-template-columns: repeat(2, 1fr);
            }
        }
        .stat-card {
            background: #0d1322;
            border: 1px solid var(--border-color);
            border-radius: 10px;
            padding: 14px 16px;
            display: flex;
            flex-direction: column;
            gap: 6px;
            position: relative;
        }
        .stat-card-header {
            display: flex;
            align-items: center;
            gap: 6px;
            font-size: 10px;
            font-weight: 800;
            color: var(--text-muted);
            text-transform: uppercase;
            letter-spacing: 0.05em;
        }
        .stat-card-val {
            font-size: 18px;
            font-weight: 900;
            font-family: var(--font-mono);
            letter-spacing: -0.02em;
        }
        .stat-val-balance { color: #60a5fa; }
        .stat-val-spend { color: #c084fc; }
        .stat-val-calls { color: #f1f5f9; }
        .stat-val-success { color: #34d399; }
        .stat-val-failed { color: #fb7185; }
        .active-badge-pill {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            padding: 4px 10px;
            border-radius: 20px;
            font-size: 10px;
            font-weight: 800;
            background: rgba(16, 185, 129, 0.15);
            color: var(--emerald-400);
            border: 1px solid rgba(16, 185, 129, 0.3);
            text-transform: uppercase;
        }

        /* ── ACTIVITY / RECENT API CALLS LOG (SCREENSHOT 2) ── */
        .status-pill {
            display: inline-flex;
            align-items: center;
            gap: 5px;
            padding: 3px 8px;
            border-radius: 6px;
            font-size: 10px;
            font-weight: 800;
            text-transform: uppercase;
        }
        .status-pill-success {
            background: rgba(16, 185, 129, 0.15);
            color: #34d399;
            border: 1px solid rgba(16, 185, 129, 0.3);
        }
        .status-pill-failed {
            background: rgba(244, 63, 94, 0.15);
            color: #fb7185;
            border: 1px solid rgba(244, 63, 94, 0.3);
        }

        /* ── SERVICE WORKFLOW CARDS (SCREENSHOT 3) ── */
        .workflows-grid {
            display: grid;
            grid-template-columns: repeat(2, 1fr);
            gap: 14px;
            margin-top: 6px;
        }
        @media (max-width: 720px) {
            .workflows-grid {
                grid-template-columns: 1fr;
            }
        }
        .workflow-card {
            background: #0d1322;
            border-radius: 10px;
            padding: 16px;
            border: 1px solid var(--border-color);
            display: flex;
            flex-direction: column;
            gap: 10px;
            transition: transform 0.15s ease, border-color 0.15s ease;
        }
        .workflow-card:hover {
            transform: translateY(-2px);
        }
        .wf-blue { border-left: 4px solid #3b82f6; }
        .wf-cyan { border-left: 4px solid #06b6d4; }
        .wf-purple { border-left: 4px solid #a855f7; }
        .wf-emerald { border-left: 4px solid #10b981; }
        .wf-amber { border-left: 4px solid #f59e0b; }
        .wf-indigo { border-left: 4px solid #6366f1; }

        .workflow-title {
            font-size: 13px;
            font-weight: 800;
            color: #ffffff;
            display: flex;
            align-items: center;
            justify-content: space-between;
        }
        .workflow-steps {
            list-style: none;
            display: flex;
            flex-direction: column;
            gap: 6px;
            font-size: 12px;
            color: var(--text-muted);
        }
        .workflow-steps li {
            display: flex;
            align-items: flex-start;
            gap: 8px;
            line-height: 1.4;
        }
        .step-num {
            font-family: var(--font-mono);
            font-weight: 700;
            color: var(--emerald-400);
            min-width: 14px;
        }

        /* ── RESPONSES & STATUS CODES TABLE (SCREENSHOT 4) ── */
        .table-responsive {
            width: 100%;
            overflow-x: auto;
            border: 1px solid var(--border-color);
            border-radius: 8px;
            margin: 10px 0 14px;
        }
        table {
            width: 100%;
            border-collapse: collapse;
            font-size: 12px;
            text-align: left;
            min-width: 600px;
        }
        th {
            background: var(--bg-card-subtle);
            color: var(--text-muted);
            font-size: 10px;
            font-weight: 800;
            text-transform: uppercase;
            letter-spacing: 0.05em;
            padding: 10px 14px;
            border-bottom: 1px solid var(--border-color);
        }
        td {
            padding: 10px 14px;
            border-bottom: 1px solid var(--border-color);
            color: var(--text-main);
            vertical-align: middle;
        }
        tr:last-child td { border-bottom: none; }
        tr:hover td { background: rgba(255, 255, 255, 0.015); }
        .code-pill {
            font-family: var(--font-mono);
            font-size: 11px;
            font-weight: 800;
            padding: 2px 8px;
            border-radius: 6px;
            display: inline-block;
        }
        .code-200 { background: rgba(16, 185, 129, 0.2); color: #34d399; }
        .code-400 { background: rgba(244, 63, 94, 0.2); color: #fb7185; }
        .code-401 { background: rgba(245, 158, 11, 0.2); color: #fbbf24; }
        .code-402 { background: rgba(168, 85, 247, 0.2); color: #c084fc; }
        .code-403 { background: rgba(244, 63, 94, 0.2); color: #f87171; }
        .code-404 { background: rgba(148, 163, 184, 0.2); color: #cbd5e1; }
        .code-405 { background: rgba(59, 130, 246, 0.2); color: #60a5fa; }
        .code-409 { background: rgba(245, 158, 11, 0.2); color: #fcd34d; }
        .code-422 { background: rgba(236, 72, 153, 0.2); color: #f472b6; }
        .code-429 { background: rgba(249, 115, 22, 0.2); color: #fb923c; }
        .code-500 { background: rgba(239, 68, 68, 0.2); color: #fca5a5; }
        .code-502 { background: rgba(239, 68, 68, 0.2); color: #f87171; }

        /* ── AVAILABLE ENDPOINTS TABLE (SCREENSHOT 5) ── */
        .method-badge {
            font-family: var(--font-mono);
            font-size: 10px;
            font-weight: 800;
            padding: 3px 8px;
            border-radius: 5px;
            text-transform: uppercase;
            display: inline-block;
        }
        .method-post {
            background: rgba(59, 130, 246, 0.18);
            color: #60a5fa;
            border: 1px solid rgba(59, 130, 246, 0.35);
        }
        .method-get {
            background: rgba(16, 185, 129, 0.18);
            color: #34d399;
            border: 1px solid rgba(16, 185, 129, 0.35);
        }
        .endpoint-path {
            font-family: var(--font-mono);
            font-size: 12px;
            color: #e2e8f0;
            font-weight: 600;
        }
        .endpoint-alias {
            font-family: var(--font-mono);
            font-size: 10px;
            color: var(--text-dim);
            margin-top: 2px;
        }

        /* KEY BOX & CREDENTIALS */
        .key-box {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            background: var(--bg-input);
            border: 1px solid var(--border-color);
            border-radius: 8px;
            padding: 10px 14px;
            font-family: var(--font-mono);
            font-size: 12px;
            color: var(--emerald-400);
            word-break: break-all;
            margin-bottom: 12px;
        }
        .key-text {
            flex: 1;
            min-width: 0;
            overflow-x: auto;
        }
        .key-actions {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
            gap: 8px;
        }
        .security-note {
            font-size: 11px;
            color: var(--amber-500);
            background: rgba(245, 158, 11, 0.08);
            border: 1px solid rgba(245, 158, 11, 0.25);
            border-radius: 6px;
            padding: 9px 13px;
            margin-top: 12px;
            line-height: 1.5;
        }

        /* PRICING GRID */
        .pricing-grid {
            display: grid;
            grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
            gap: 10px;
            margin-top: 12px;
        }
        @media (max-width: 480px) {
            .pricing-grid {
                grid-template-columns: repeat(2, 1fr);
            }
        }
        .price-card {
            background: var(--bg-card-subtle);
            border: 1px solid var(--border-color);
            border-radius: 10px;
            padding: 12px;
            display: flex;
            flex-direction: column;
            transition: transform 0.15s ease, border-color 0.15s ease;
        }
        .price-card:hover {
            border-color: var(--emerald-500);
            transform: translateY(-2px);
        }
        .price-title {
            font-size: 10px;
            font-weight: 700;
            color: var(--text-muted);
            text-transform: uppercase;
            letter-spacing: 0.04em;
            margin-bottom: 4px;
        }
        .price-amt {
            font-size: 18px;
            font-weight: 800;
            color: var(--emerald-400);
            line-height: 1.2;
        }
        .price-badge-free {
            color: var(--blue-400);
        }
        .price-unit {
            font-size: 10px;
            color: var(--text-dim);
            margin-top: 2px;
        }

        /* QUICK NAV BAR */
        .quick-nav {
            display: flex;
            align-items: center;
            gap: 8px;
            overflow-x: auto;
            white-space: nowrap;
            padding: 8px 0 14px;
            margin-bottom: 14px;
            -webkit-overflow-scrolling: touch;
        }
        .quick-nav::-webkit-scrollbar { height: 4px; }
        .quick-nav::-webkit-scrollbar-thumb { background: var(--border-color); border-radius: 4px; }
        .nav-pill {
            padding: 6px 12px;
            border-radius: 20px;
            background: var(--bg-card);
            border: 1px solid var(--border-color);
            color: var(--text-muted);
            font-size: 11px;
            font-weight: 700;
            text-decoration: none !important;
            transition: all 0.15s;
        }
        .nav-pill:hover, .nav-pill.active {
            background: var(--emerald-600);
            color: #ffffff;
            border-color: var(--emerald-500);
        }

        /* ENDPOINT SPECIFICATION CARD */
        .endpoint-card {
            background: var(--bg-card);
            border: 1px solid var(--border-color);
            border-radius: 12px;
            margin-bottom: 20px;
            overflow: hidden;
        }
        .endpoint-header {
            padding: 14px 16px;
            background: var(--bg-card-subtle);
            border-bottom: 1px solid var(--border-color);
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            flex-wrap: wrap;
        }
        .endpoint-title-row {
            display: flex;
            align-items: center;
            gap: 8px;
            flex-wrap: wrap;
        }
        .badge-method {
            padding: 3px 8px;
            border-radius: 6px;
            font-family: var(--font-mono);
            font-size: 11px;
            font-weight: 800;
            text-transform: uppercase;
        }
        .badge-post { background: rgba(59, 130, 246, 0.2); color: #60a5fa; border: 1px solid rgba(59, 130, 246, 0.4); }
        .badge-get { background: rgba(16, 185, 129, 0.2); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.4); }
        .endpoint-name {
            font-size: 14px;
            font-weight: 800;
            color: var(--text-main);
        }
        .badge-fee {
            padding: 3px 9px;
            border-radius: 12px;
            font-size: 11px;
            font-weight: 800;
            background: rgba(16, 185, 129, 0.15);
            color: var(--emerald-400);
            border: 1px solid rgba(16, 185, 129, 0.3);
        }
        .endpoint-url-bar {
            display: flex;
            align-items: center;
            gap: 8px;
            background: #060911;
            padding: 10px 16px;
            border-bottom: 1px solid var(--border-color);
            font-family: var(--font-mono);
            font-size: 12px;
            color: #cbd5e1;
            overflow-x: auto;
        }
        .endpoint-desc {
            padding: 12px 16px;
            font-size: 12px;
            color: var(--text-muted);
            border-bottom: 1px solid var(--border-color);
            line-height: 1.6;
        }
        .endpoint-body {
            padding: 16px;
        }

        /* CODE BLOCK */
        .code-title {
            font-size: 11px;
            font-weight: 700;
            text-transform: uppercase;
            color: var(--text-muted);
            margin: 12px 0 6px;
            letter-spacing: 0.05em;
            display: flex;
            align-items: center;
            justify-content: space-between;
        }
        .code-block {
            background: #050811;
            border: 1px solid #1a2234;
            border-radius: 8px;
            padding: 12px;
            font-family: var(--font-mono);
            font-size: 11px;
            line-height: 1.6;
            color: #e2e8f0;
            overflow-x: auto;
            position: relative;
            margin-bottom: 12px;
            white-space: pre;
        }

        /* FOOTER */
        .footer {
            border-top: 1px solid var(--border-color);
            padding: 26px 0 44px;
            text-align: center;
            font-size: 12px;
            color: var(--text-dim);
        }
    </style>
</head>
<body>

    <!-- TOP NAVIGATION -->
    <header class="top-nav">
        <div class="container nav-inner">
            <div class="brand-badge">
                <div class="brand-logo-icon">OS</div>
                <div class="brand-title-wrap">
                    <span class="brand-name">OFONITECH SOLUTIONZ</span>
                    <span class="brand-sub">myninverify.com API Gateway</span>
                </div>
            </div>
            <div class="nav-actions">
                <a href="#overview" id="navOverviewLink" style="display: none;" class="btn btn-outline btn-sm">Overview</a>
                <a href="#endpoints" class="btn btn-outline btn-sm">Endpoints</a>
                <a href="#status-codes" class="btn btn-outline btn-sm">Status Codes</a>
                <a href="/developer?tab=tester" class="btn btn-outline btn-sm">API Tester</a>
                <a href="/dashboard" class="btn btn-emerald btn-sm">Dashboard</a>
            </div>
        </div>
    </header>

    <div class="container">

        <!-- HERO BANNER -->
        <section class="hero">
            <div class="hero-tag">
                <span class="live-dot"></span> Official API Documentation v2.0
            </div>
            <h1>OFONITECH SOLUTIONZ</h1>
            <p class="hero-sub">
                Authoritative Identity Verification &amp; Clearance API Gateway. Seamlessly query real-time NIN, BVN, and Phone records, execute NIN Validations, submit IPE Clearances, and automate Personalization workflows with high-performance JSON REST endpoints.
            </p>
            <div class="hero-meta">
                <div class="meta-pill">
                    <span class="live-dot"></span> Base Gateway: <strong style="color:#fff; margin-left:4px;">https://myninverify.com/api/v1</strong>
                </div>
                <div class="meta-pill">
                    Protocol: <strong style="color:#fff; margin-left:4px;">JSON / REST (HTTPS)</strong>
                </div>
                <div class="meta-pill">
                    Availability: <strong style="color:#34d399; margin-left:4px;">99.98% High Uptime</strong>
                </div>
            </div>
        </section>

        <!-- ── SCREENSHOT 1: API OVERVIEW / DEVELOPER ACCOUNT (ADMIN-ONLY VISIBILITY) ── -->
        <section class="card" id="overview" style="display: none;">
            <div class="card-header">
                <div class="card-title-wrap">
                    <span class="card-eyebrow">&lt;/&gt; DEVELOPER ACCOUNT</span>
                    <span class="card-title">API Overview</span>
                </div>
                <span class="active-badge-pill"><span class="live-dot"></span> ACTIVE</span>
            </div>
            <div class="api-overview-grid">
                <div class="stat-card">
                    <div class="stat-card-header">
                        <span>💼</span> BALANCE
                    </div>
                    <div class="stat-card-val stat-val-balance" id="overviewBal">₦18,329.00</div>
                </div>
                <div class="stat-card">
                    <div class="stat-card-header">
                        <span>💰</span> SPEND
                    </div>
                    <div class="stat-card-val stat-val-spend">₦25,470.00</div>
                </div>
                <div class="stat-card">
                    <div class="stat-card-header">
                        <span>🔄</span> API CALLS
                    </div>
                    <div class="stat-card-val stat-val-calls">3,777</div>
                </div>
                <div class="stat-card">
                    <div class="stat-card-header">
                        <span>✅</span> SUCCESS
                    </div>
                    <div class="stat-card-val stat-val-success">241</div>
                </div>
                <div class="stat-card">
                    <div class="stat-card-header">
                        <span>🔴</span> FAILED
                    </div>
                    <div class="stat-card-val stat-val-failed">102</div>
                </div>
            </div>
            <p style="font-size:11px; color:var(--text-muted); margin-top:12px;">
                Live metrics are synchronized with your authenticated developer key. Track remaining balance, success ratios, and transaction counts in real-time.
            </p>
        </section>

        <!-- ── SCREENSHOT 2: RECENT API CALLS LOG TABLE ── -->
        <section class="card" id="activity">
            <div class="card-header">
                <div class="card-title-wrap">
                    <span class="card-eyebrow">ACTIVITY</span>
                    <span class="card-title">Recent API Calls</span>
                </div>
                <a href="/developer" class="btn btn-outline btn-sm">View All</a>
            </div>
            <div class="table-responsive">
                <table>
                    <thead>
                        <tr>
                            <th>ENDPOINT</th>
                            <th>STATUS</th>
                            <th>CODE</th>
                            <th>BEFORE</th>
                            <th>AFTER</th>
                            <th>DATE</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr>
                            <td><span class="endpoint-path">/api/v1/verify/nin</span></td>
                            <td><span class="status-pill status-pill-failed"><span class="live-dot dot-red"></span> FAILED</span></td>
                            <td><span class="code-pill code-400">400</span></td>
                            <td>₦5,000.00</td>
                            <td style="color:#34d399; font-weight:700;">₦5,000.00</td>
                            <td style="color:var(--text-dim); font-size:11px;">2026-11-03 16:56:38</td>
                        </tr>
                        <tr>
                            <td><span class="endpoint-path">/api/v1/verify/nin</span></td>
                            <td><span class="status-pill status-pill-failed"><span class="live-dot dot-red"></span> FAILED</span></td>
                            <td><span class="code-pill code-400">400</span></td>
                            <td>₦5,000.00</td>
                            <td style="color:#34d399; font-weight:700;">₦5,000.00</td>
                            <td style="color:var(--text-dim); font-size:11px;">2026-11-03 16:56:29</td>
                        </tr>
                        <tr>
                            <td><span class="endpoint-path">/api/v1/verify/nin</span></td>
                            <td><span class="status-pill status-pill-success"><span class="live-dot"></span> SUCCESS</span></td>
                            <td><span class="code-pill code-200">200</span></td>
                            <td>₦5,130.00</td>
                            <td>₦5,000.00</td>
                            <td style="color:var(--text-dim); font-size:11px;">2026-11-03 16:50:11</td>
                        </tr>
                        <tr>
                            <td><span class="endpoint-path">/api/v1/verify/nin</span></td>
                            <td><span class="status-pill status-pill-success"><span class="live-dot"></span> SUCCESS</span></td>
                            <td><span class="code-pill code-200">200</span></td>
                            <td>₦5,260.00</td>
                            <td>₦5,130.00</td>
                            <td style="color:var(--text-dim); font-size:11px;">2026-11-03 16:37:04</td>
                        </tr>
                        <tr>
                            <td><span class="endpoint-path">/api/v1/verify/nin</span></td>
                            <td><span class="status-pill status-pill-success"><span class="live-dot"></span> SUCCESS</span></td>
                            <td><span class="code-pill code-200">200</span></td>
                            <td>₦5,390.00</td>
                            <td>₦5,260.00</td>
                            <td style="color:var(--text-dim); font-size:11px;">2026-11-03 16:18:17</td>
                        </tr>
                        <tr>
                            <td><span class="endpoint-path">/api/v1/verify/phone</span></td>
                            <td><span class="status-pill status-pill-success"><span class="live-dot"></span> SUCCESS</span></td>
                            <td><span class="code-pill code-200">200</span></td>
                            <td>₦5,520.00</td>
                            <td>₦5,390.00</td>
                            <td style="color:var(--text-dim); font-size:11px;">2026-11-03 16:17:29</td>
                        </tr>
                    </tbody>
                </table>
            </div>
            <div class="security-note" style="border-color: rgba(52, 211, 153, 0.3); background: rgba(5, 150, 105, 0.08); color: #34d399;">
                <strong>Guaranteed ₦0.00 Charge on Failures:</strong> Notice in the log above that failed queries (e.g. invalid NIN or "No record found") result in <strong>strictly ₦0.00 deducted</strong> (Before Balance = After Balance). Your account is charged only when authoritative data is returned.
            </div>
        </section>

        <!-- ── SCREENSHOT 3: SERVICE WORKFLOWS ── -->
        <section class="card" id="workflows">
            <div class="card-header">
                <div class="card-title-wrap">
                    <span class="card-eyebrow">INTEGRATION GUIDES</span>
                    <span class="card-title">Service Workflows</span>
                </div>
                <span class="badge-fee">7 Supported Flows</span>
            </div>
            <div class="workflows-grid">
                <!-- Workflow 1 -->
                <div class="workflow-card wf-blue">
                    <div class="workflow-title">
                        <span>Standard Verification</span>
                        <span style="font-size:10px; color:#60a5fa;">Fast Bio-Data</span>
                    </div>
                    <ul class="workflow-steps">
                        <li><span class="step-num">1.</span> POST to /api/v1/verify/nin</li>
                        <li><span class="step-num">2.</span> Receive normalized verification result</li>
                        <li><span class="step-num">3.</span> Use generated high-resolution PDF when available</li>
                    </ul>
                </div>

                <!-- Workflow 2 -->
                <div class="workflow-card wf-cyan">
                    <div class="workflow-title">
                        <span>Full NIN &amp; Phone Data</span>
                        <span style="font-size:10px; color:#2dd4bf;">Deep Biometrics</span>
                    </div>
                    <ul class="workflow-steps">
                        <li><span class="step-num">1.</span> POST to /api/v1/verify/phone</li>
                        <li><span class="step-num">2.</span> Receive complete identity profile</li>
                        <li><span class="step-num">3.</span> Receive full Base64 photograph</li>
                        <li><span class="step-num">4.</span> Render data directly in your application</li>
                    </ul>
                </div>

                <!-- Workflow 3 -->
                <div class="workflow-card wf-purple">
                    <div class="workflow-title">
                        <span>NIN Validation</span>
                        <span style="font-size:10px; color:#c084fc;">NIMC Error Fix</span>
                    </div>
                    <ul class="workflow-steps">
                        <li><span class="step-num">1.</span> Submit validation request (/api/v1/validation/submit)</li>
                        <li><span class="step-num">2.</span> Receive reference batch ID</li>
                        <li><span class="step-num">3.</span> Check validation status (/api/v1/validation/status)</li>
                        <li><span class="step-num">4.</span> View validation reply once processed</li>
                    </ul>
                </div>

                <!-- Workflow 4 -->
                <div class="workflow-card wf-emerald">
                    <div class="workflow-title">
                        <span>BVN CRM</span>
                        <span style="font-size:10px; color:#34d399;">Dispute Resolution</span>
                    </div>
                    <ul class="workflow-steps">
                        <li><span class="step-num">1.</span> Submit request + screenshot (/api/v1/bvn/crm)</li>
                        <li><span class="step-num">2.</span> Save tracking reference</li>
                        <li><span class="step-num">3.</span> Check status periodically</li>
                        <li><span class="step-num">4.</span> Retrieve authoritative resolution result</li>
                    </ul>
                </div>

                <!-- Workflow 5 -->
                <div class="workflow-card wf-amber">
                    <div class="workflow-title">
                        <span>Modification IPE</span>
                        <span style="font-size:10px; color:#f59e0b;">Data Change</span>
                    </div>
                    <ul class="workflow-steps">
                        <li><span class="step-num">1.</span> Submit modification request (/api/v1/ipe/modification)</li>
                        <li><span class="step-num">2.</span> Save tracking ID</li>
                        <li><span class="step-num">3.</span> Check status with /api/v1/ipe/status</li>
                        <li><span class="step-num">4.</span> Wait for clearance completion</li>
                    </ul>
                </div>

                <!-- Workflow 6 -->
                <div class="workflow-card wf-blue">
                    <div class="workflow-title">
                        <span>IPE Clearance</span>
                        <span style="font-size:10px; color:#60a5fa;">Immigration / Clearance</span>
                    </div>
                    <ul class="workflow-steps">
                        <li><span class="step-num">1.</span> Submit tracking IDs (/api/v1/ipe/submit)</li>
                        <li><span class="step-num">2.</span> Requests sent immediately to server</li>
                        <li><span class="step-num">3.</span> Receive batch results and receipts</li>
                        <li><span class="step-num">4.</span> Check pending records via status API</li>
                    </ul>
                </div>

                <!-- Workflow 7 -->
                <div class="workflow-card wf-indigo" style="grid-column: 1 / -1;">
                    <div class="workflow-title">
                        <span>Personalization</span>
                        <span style="font-size:10px; color:#818cf8;">Slip Printing &amp; Binding</span>
                    </div>
                    <ul class="workflow-steps">
                        <li><span class="step-num">1.</span> Submit tracking ID + slip type to /api/v1/personalization</li>
                        <li><span class="step-num">2.</span> Save reference personalization ID</li>
                        <li><span class="step-num">3.</span> Check status until completed</li>
                        <li><span class="step-num">4.</span> Use V2 status endpoint (/api/v2/personalization/status) to obtain high-speed download_url</li>
                    </ul>
                </div>
            </div>
        </section>

        <!-- ── SCREENSHOT 4: HTTP STATUS CODES ── -->
        <section class="card" id="status-codes">
            <div class="card-header">
                <div class="card-title-wrap">
                    <span class="card-eyebrow">RESPONSES</span>
                    <span class="card-title">HTTP Status Codes</span>
                </div>
                <span class="badge-fee">Standard RFC REST Specs</span>
            </div>
            <div class="table-responsive">
                <table>
                    <thead>
                        <tr>
                            <th style="width:100px;">CODE</th>
                            <th style="width:220px;">DESCRIPTION</th>
                            <th>MEANING</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr>
                            <td><span class="code-pill code-200">200</span></td>
                            <td><strong>Successful Request</strong></td>
                            <td>Request completed successfully.</td>
                        </tr>
                        <tr>
                            <td><span class="code-pill code-400">400</span></td>
                            <td><strong>Bad Request</strong></td>
                            <td>Invalid request or provider verification failed. (₦0.00 charge)</td>
                        </tr>
                        <tr>
                            <td><span class="code-pill code-401">401</span></td>
                            <td><strong>Unauthorized</strong></td>
                            <td>Invalid or missing API key. Provide in header: x-api-key or Authorization: Bearer.</td>
                        </tr>
                        <tr>
                            <td><span class="code-pill code-402">402</span></td>
                            <td><strong>Payment Required</strong></td>
                            <td>Insufficient API wallet balance. Please top up your wallet.</td>
                        </tr>
                        <tr>
                            <td><span class="code-pill code-403">403</span></td>
                            <td><strong>Forbidden</strong></td>
                            <td>API access suspended or forbidden for this account.</td>
                        </tr>
                        <tr>
                            <td><span class="code-pill code-404">404</span></td>
                            <td><strong>Not Found</strong></td>
                            <td>Requested record not found in national registry.</td>
                        </tr>
                        <tr>
                            <td><span class="code-pill code-405">405</span></td>
                            <td><strong>Method Not Allowed</strong></td>
                            <td>Endpoint accepts POST only (or specified HTTP method).</td>
                        </tr>
                        <tr>
                            <td><span class="code-pill code-409">409</span></td>
                            <td><strong>Duplicate Request</strong></td>
                            <td>Duplicate submission detected within short window.</td>
                        </tr>
                        <tr>
                            <td><span class="code-pill code-422">422</span></td>
                            <td><strong>Unprocessable Entity</strong></td>
                            <td>Request validation failed (e.g. NIN is not 11 numeric digits).</td>
                        </tr>
                        <tr>
                            <td><span class="code-pill code-429">429</span></td>
                            <td><strong>Too Many Requests</strong></td>
                            <td>Rate limit exceeded. Default limit is 60 requests per minute.</td>
                        </tr>
                        <tr>
                            <td><span class="code-pill code-500">500</span></td>
                            <td><strong>Internal Server Error</strong></td>
                            <td>Server or configuration error.</td>
                        </tr>
                        <tr>
                            <td><span class="code-pill code-502">502</span></td>
                            <td><strong>Provider Error</strong></td>
                            <td>Unable to connect to upstream verification provider or provider returned invalid response.</td>
                        </tr>
                    </tbody>
                </table>
            </div>
        </section>

        <!-- ── SCREENSHOT 5: AVAILABLE ENDPOINTS TABLE ── -->
        <section class="card" id="endpoints">
            <div class="card-header">
                <div class="card-title-wrap">
                    <span class="card-eyebrow">API ROUTES</span>
                    <span class="card-title">Available Endpoints</span>
                </div>
                <span class="badge-fee">myninverify.com Gateway (mv...)</span>
            </div>
            <p style="font-size:12px; color:var(--text-muted); margin-bottom:12px;">
                All requests must target <code>https://myninverify.com</code> with your live API key. Legacy and direct aliases are fully supported for seamless compatibility.
            </p>
            <div class="table-responsive">
                <table>
                    <thead>
                        <tr>
                            <th style="width:320px;">ENDPOINT</th>
                            <th style="width:110px;">METHOD</th>
                            <th>DESCRIPTION</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr>
                            <td>
                                <div class=\"endpoint-path\">/api/v1/verify/nin</div>
                                <div class=\"endpoint-alias\">Alias: /api/v1/verify.php</div>
                            </td>
                            <td><span class="method-badge method-post">POST</span></td>
                            <td>NIN / Phone / BVN / Demographic Verification (Biometrics &amp; Slip)</td>
                        </tr>
                        <tr>
                            <td>
                                <div class=\"endpoint-path\">/api/v1/verify/data</div>
                                <div class=\"endpoint-alias\">Alias: /api/v1/verify_data.php</div>
                            </td>
                            <td><span class="method-badge method-post">POST</span></td>
                            <td>Verification with raw provider response</td>
                        </tr>
                        <tr>
                            <td>
                                <div class=\"endpoint-path\">/api/v1/verify/phone</div>
                                <div class=\"endpoint-alias\">Alias: /api/v1/nin_phone_verify.php</div>
                            </td>
                            <td><span class="method-badge method-post">POST</span></td>
                            <td>NIN &amp; Phone Verification — complete identity data and full Base64 photo</td>
                        </tr>
                        <tr>
                            <td>
                                <div class=\"endpoint-path\">/api/v1/verify/bvn</div>
                            </td>
                            <td><span class="method-badge method-post">POST</span></td>
                            <td>BVN Verification — authoritative citizen bank record</td>
                        </tr>
                        <tr>
                            <td>
                                <div class=\"endpoint-path\">/api/v1/verify/demographic</div>
                            </td>
                            <td><span class="method-badge method-post">POST</span></td>
                            <td>Demographic Lookup (first_name, last_name, dob)</td>
                        </tr>
                        <tr>
                            <td>
                                <div class=\"endpoint-path\">/api/v1/validation/submit</div>
                                <div class=\"endpoint-alias\">Alias: /api/v1/nin_validation.php</div>
                            </td>
                            <td><span class="method-badge method-post">POST</span></td>
                            <td>Submit Single NIN Validation Request (No Record, Photo, SIM, Bank)</td>
                        </tr>
                        <tr>
                            <td>
                                <div class=\"endpoint-path\">/api/v1/validation/status</div>
                                <div class=\"endpoint-alias\">Alias: /api/v1/nin_validation_status.php</div>
                            </td>
                            <td><span class="method-badge method-post">POST / GET</span></td>
                            <td>Check Single NIN Validation Status</td>
                        </tr>
                        <tr>
                            <td>
                                <div class=\"endpoint-path\">/api/v1/validation/v2/submit</div>
                                <div class=\"endpoint-alias\">Alias: /api/v1/nin_validation_v2.php</div>
                            </td>
                            <td><span class="method-badge method-post">POST</span></td>
                            <td>Submit NIN Validation V2 (batch of up to 20, charged on acceptance)</td>
                        </tr>
                        <tr>
                            <td>
                                <div class=\"endpoint-path\">/api/v1/validation/v2/status</div>
                                <div class=\"endpoint-alias\">Alias: /api/v1/nin_validation_v2_status.php</div>
                            </td>
                            <td><span class="method-badge method-post">POST / GET</span></td>
                            <td>NIN Validation V2 Status (by batch or NIN)</td>
                        </tr>
                        <tr>
                            <td>
                                <div class=\"endpoint-path\">/api/v1/bvn/crm</div>
                                <div class=\"endpoint-alias\">Alias: /api/v1/bvn_crm.php</div>
                            </td>
                            <td><span class="method-badge method-post">POST</span></td>
                            <td>Submit BVN CRM (ticket resolution)</td>
                        </tr>
                        <tr>
                            <td>
                                <div class=\"endpoint-path\">/api/v1/bvn/crm/status</div>
                                <div class=\"endpoint-alias\">Alias: /api/v1/bvn_crm_status.php</div>
                            </td>
                            <td><span class="method-badge method-post">POST / GET</span></td>
                            <td>BVN CRM Status</td>
                        </tr>
                        <tr>
                            <td>
                                <div class=\"endpoint-path\">/api/v1/ipe/modification</div>
                                <div class=\"endpoint-alias\">Alias: /api/v1/modification_ipe.php</div>
                            </td>
                            <td><span class="method-badge method-post">POST</span></td>
                            <td>Submit Modification IPE</td>
                        </tr>
                        <tr>
                            <td>
                                <div class=\"endpoint-path\">/api/v1/ipe/modification/status</div>
                                <div class=\"endpoint-alias\">Alias: /api/v1/modification_ipe_status.php</div>
                            </td>
                            <td><span class="method-badge method-post">POST / GET</span></td>
                            <td>Modification IPE Status</td>
                        </tr>
                        <tr>
                            <td>
                                <div class=\"endpoint-path\">/api/v1/bvn/retrieval</div>
                                <div class=\"endpoint-alias\">Alias: /api/v1/bvn_retrieval.php</div>
                            </td>
                            <td><span class="method-badge method-post">POST</span></td>
                            <td>Submit BVN Retrieval Request</td>
                        </tr>
                        <tr>
                            <td>
                                <div class=\"endpoint-path\">/api/v1/bvn/retrieval/status</div>
                                <div class=\"endpoint-alias\">Alias: /api/v1/bvn_retrieval_status.php</div>
                            </td>
                            <td><span class="method-badge method-post">POST / GET</span></td>
                            <td>BVN Retrieval Status</td>
                        </tr>
                        <tr>
                            <td>
                                <div class=\"endpoint-path\">/api/v1/ipe/submit</div>
                                <div class=\"endpoint-alias\">Alias: /api/v1/ipe_clearance.php</div>
                            </td>
                            <td><span class="method-badge method-post">POST</span></td>
                            <td>Submit IPE Clearance</td>
                        </tr>
                        <tr>
                            <td>
                                <div class=\"endpoint-path\">/api/v1/ipe/status</div>
                                <div class=\"endpoint-alias\">Alias: /api/v1/ipe_clearance_status.php</div>
                            </td>
                            <td><span class="method-badge method-post">POST / GET</span></td>
                            <td>IPE Clearance Status</td>
                        </tr>
                        <tr>
                            <td>
                                <div class=\"endpoint-path\">/api/v1/ipe/special</div>
                                <div class=\"endpoint-alias\">Alias: /api/v1/ipe_special.php</div>
                            </td>
                            <td><span class="method-badge method-post">POST</span></td>
                            <td>Submit IPE Special (HIT, Ready for Abis, Blocked)</td>
                        </tr>
                        <tr>
                            <td>
                                <div class=\"endpoint-path\">/api/v1/ipe/special/status</div>
                                <div class=\"endpoint-alias\">Alias: /api/v1/ipe_special_status.php</div>
                            </td>
                            <td><span class="method-badge method-get">GET / POST</span></td>
                            <td>IPE Special Status (by batch or tracking ID)</td>
                        </tr>
                        <tr>
                            <td>
                                <div class=\"endpoint-path\">/api/v1/personalization</div>
                                <div class=\"endpoint-alias\">Alias: /api/v1/personalization.php</div>
                            </td>
                            <td><span class="method-badge method-post">POST</span></td>
                            <td>Submit Personalization Request</td>
                        </tr>
                        <tr>
                            <td>
                                <div class=\"endpoint-path\">/api/v1/personalization/status</div>
                                <div class=\"endpoint-alias\">Alias: /api/v1/personalization_status.php</div>
                            </td>
                            <td><span class="method-badge method-post">POST / GET</span></td>
                            <td>Check Personalization Status (V1)</td>
                        </tr>
                        <tr>
                            <td>
                                <div class=\"endpoint-path\">/api/v2/personalization/status</div>
                                <div class=\"endpoint-alias\">Alias: /api/v2/personalization_status.php</div>
                            </td>
                            <td><span class="method-badge method-post">POST / GET</span></td>
                            <td>Personalization V2 — includes download_url</td>
                        </tr>
                        <tr>
                            <td>
                                <div class=\"endpoint-path\">/api/v1/wallet/balance</div>
                            </td>
                            <td><span class="method-badge method-get">GET</span></td>
                            <td>Developer Wallet Balance &amp; Rates</td>
                        </tr>
                    </tbody>
                </table>
            </div>
        </section>

        <!-- YOUR CREDENTIALS CARD -->
        <section class="card" id="credentials">
            <div class="card-header">
                <div class="card-title-wrap">
                    <span class="card-eyebrow">Authentication</span>
                    <span class="card-title">Your Live API Key</span>
                </div>
                <span class="badge-fee">Bearer / x-api-key</span>
            </div>
            <div class="key-box">
                <span class="key-text" id="liveApiKeyText">mnv_live_your_api_key_here</span>
                <button class="btn btn-emerald btn-sm" onclick="copyApiKey()">Copy Key</button>
            </div>
            <div class="key-actions">
                <a href="/developer" class="btn btn-outline btn-sm">Manage API Keys</a>
                <a href="/fund" class="btn btn-emerald btn-sm">Top Up Wallet</a>
                <a href="/developer?tab=tester" class="btn btn-outline btn-sm">Test API Console</a>
            </div>
            <div class="security-note">
                <strong>Security Guard:</strong> Never expose your live API key in frontend code (React, Vue, browsers, mobile APKs). Always route requests through your own backend server.
            </div>
        </section>

        <!-- LIVE PRICING MATRIX -->
        <section class="card" id="pricing">
            <div class="card-header">
                <div class="card-title-wrap">
                    <span class="card-eyebrow">Transparent Billing</span>
                    <span class="card-title">Live API Pricing Matrix</span>
                </div>
                <span class="badge-fee">Debited on Success Only</span>
            </div>
            <p style="font-size:12px; color:var(--text-muted); margin-bottom:10px;">
                Your account is charged automatically via atomic wallet balance deductions. Failed or not-found lookups incur <strong>strictly ₦0.00</strong>.
            </p>
            <div class="pricing-grid">
                <div class="price-card">
                    <span class="price-title">NIN Verification</span>
                    <span class="price-amt">₦130.00</span>
                    <span class="price-unit">per successful call</span>
                </div>
                <div class="price-card">
                    <span class="price-title">Phone Verification</span>
                    <span class="price-amt">₦130.00</span>
                    <span class="price-unit">per successful call</span>
                </div>
                <div class="price-card">
                    <span class="price-title">BVN Verification</span>
                    <span class="price-amt">₦130.00</span>
                    <span class="price-unit">per successful call</span>
                </div>
                <div class="price-card">
                    <span class="price-title">Demographic Lookup</span>
                    <span class="price-amt">₦130.00</span>
                    <span class="price-unit">per successful call</span>
                </div>
                <div class="price-card">
                    <span class="price-title">IPE Clearance</span>
                    <span class="price-amt">₦500.00</span>
                    <span class="price-unit">per submission</span>
                </div>
                <div class="price-card">
                    <span class="price-title">NIN Validation</span>
                    <span class="price-amt">₦850.00</span>
                    <span class="price-unit">per submission / NIN</span>
                </div>
                <div class="price-card">
                    <span class="price-title">Personalization</span>
                    <span class="price-amt">₦250.00</span>
                    <span class="price-unit">per submission</span>
                </div>
                <div class="price-card">
                    <span class="price-title">24h Slip Re-download</span>
                    <span class="price-amt price-badge-free">₦0.00</span>
                    <span class="price-unit">100% Free Caching</span>
                </div>
                <div class="price-card">
                    <span class="price-title">Status / Balance Check</span>
                    <span class="price-amt price-badge-free">₦0.00</span>
                    <span class="price-unit">Unlimited Free</span>
                </div>
            </div>
        </section>

        <!-- QUICK NAV PILLS -->
        <div class="quick-nav">
            <a href="#nin" class="nav-pill active">NIN Verification</a>
            <a href="#phone" class="nav-pill">Phone Verification</a>
            <a href="#bvn" class="nav-pill">BVN Verification</a>
            <a href="#ipe" class="nav-pill">IPE Clearance</a>
            <a href="#validation" class="nav-pill">NIN Validation</a>
            <a href="#personalization" class="nav-pill">Personalization</a>
            <a href="#balance" class="nav-pill">Wallet &amp; Rates</a>
            <a href="#tester" class="nav-pill">Sandbox Key</a>
        </div>

        <!-- ENDPOINT 1: NIN VERIFICATION -->
        <article class="endpoint-card" id="nin">
            <div class="endpoint-header">
                <div class="endpoint-title-row">
                    <span class="badge-method badge-post">POST</span>
                    <span class="endpoint-name">Real-Time NIN Verification</span>
                </div>
                <span class="badge-fee">₦130.00 / call</span>
            </div>
            <div class="endpoint-url-bar">
                <span>https://myninverify.com/api/v1/verify/nin</span>
            </div>
            <div class="endpoint-desc">
                Verifies an 11-digit National Identification Number (NIN) against the live NIMC database. Returns normalized biometric citizen profile with full names, date of birth, phone number, portrait photo, and a downloadable high-resolution slip URL.
            </div>
            <div class="endpoint-body">
                <div class="code-title">Request Body (JSON)</div>
                <div class="code-block">{
  "nin": "12345678901",
  "slip_type": "standard"
}</div>

                <div class="code-title">cURL Example</div>
                <div class="code-block">curl -X POST https://myninverify.com/api/v1/verify/nin \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: YOUR_API_KEY" \\
  -d '{"nin": "12345678901", "slip_type": "standard"}'</div>

                <div class="code-title">Success Response (HTTP 200)</div>
                <div class="code-block">{
  "success": true,
  "status": "COMPLETED",
  "data": {
    "nin": "12345678901",
    "first_name": "JOHN",
    "middle_name": "CHUKWU",
    "surname": "OKONKWO",
    "birthdate": "1994-08-15",
    "gender": "male",
    "phone": "08012345678",
    "photo": "data:image/jpeg;base64,...",
    "slip_pdf_url": "https://myninverify.com/api/download-pdf?url=..."
  },
  "billing": {
    "amount_debited": 130.00,
    "remaining_balance": 4870.00
  }
}</div>
            </div>
        </article>

        <!-- ENDPOINT 2: PHONE VERIFICATION -->
        <article class="endpoint-card" id="phone">
            <div class="endpoint-header">
                <div class="endpoint-title-row">
                    <span class="badge-method badge-post">POST</span>
                    <span class="endpoint-name">Phone Number Verification</span>
                </div>
                <span class="badge-fee">₦130.00 / call</span>
            </div>
            <div class="endpoint-url-bar">
                <span>https://myninverify.com/api/v1/verify/phone</span>
            </div>
            <div class="endpoint-desc">
                Retrieves linked identity and full bio-data using a Nigerian mobile telephone number registered with NIMC.
            </div>
            <div class="endpoint-body">
                <div class="code-title">Request Body (JSON)</div>
                <div class="code-block">{
  "phone": "08012345678",
  "slip_type": "premium"
}</div>
                <div class="code-title">cURL Example</div>
                <div class="code-block">curl -X POST https://myninverify.com/api/v1/verify/phone \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: YOUR_API_KEY" \\
  -d '{"phone": "08012345678"}'</div>
            </div>
        </article>

        <!-- ENDPOINT 3: BVN VERIFICATION -->
        <article class="endpoint-card" id="bvn">
            <div class="endpoint-header">
                <div class="endpoint-title-row">
                    <span class="badge-method badge-post">POST</span>
                    <span class="endpoint-name">BVN Verification</span>
                </div>
                <span class="badge-fee">₦130.00 / call</span>
            </div>
            <div class="endpoint-url-bar">
                <span>https://myninverify.com/api/v1/verify/bvn</span>
            </div>
            <div class="endpoint-desc">
                Performs authoritative BVN lookup to verify citizen identity and bank verification record.
            </div>
            <div class="endpoint-body">
                <div class="code-title">Request Body (JSON)</div>
                <div class="code-block">{
  "bvn": "22223334445",
  "slip_type": "standard"
}</div>
                <div class="code-title">Success Response (HTTP 200)</div>
                <div class="code-block">{
  "success": true,
  "status": "COMPLETED",
  "data": {
    "bvn": "22223334445",
    "first_name": "TUNDE",
    "surname": "SALAM",
    "birthdate": "1991-03-22",
    "phone": "07032610300"
  },
  "billing": {
    "amount_debited": 130.00,
    "remaining_balance": 4740.00
  }
}</div>
            </div>
        </article>

        <!-- ENDPOINT 4: IPE CLEARANCE -->
        <article class="endpoint-card" id="ipe">
            <div class="endpoint-header">
                <div class="endpoint-title-row">
                    <span class="badge-method badge-post">POST</span>
                    <span class="endpoint-name">IPE Clearance Submission</span>
                </div>
                <span class="badge-fee">₦500.00 / submission</span>
            </div>
            <div class="endpoint-url-bar">
                <span>https://myninverify.com/api/v1/ipe/submit</span>
            </div>
            <div class="endpoint-desc">
                Submits a 15-character tracking ID for official IPE immigration / clearance processing. You receive an immediate receipt and tracking reference.
            </div>
            <div class="endpoint-body">
                <div class="code-title">Request Body (JSON)</div>
                <div class="code-block">{
  "tracking_id": "0THLT9ZSHG6RFBB",
  "category": "HIT IPE"
}</div>
                <div class="code-title">cURL Example</div>
                <div class="code-block">curl -X POST https://myninverify.com/api/v1/ipe/submit \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: YOUR_API_KEY" \\
  -d '{"tracking_id": "0THLT9ZSHG6RFBB", "category": "HIT IPE"}'</div>

                <div class="code-title">Success Response (HTTP 200)</div>
                <div class="code-block">{
  "success": true,
  "status": "QUEUED",
  "batch_id": "IPE_BATCH_9921",
  "tracking_id": "0THLT9ZSHG6RFBB",
  "reply": "IPE Clearance request submitted successfully. Check status with /api/v1/ipe/status.",
  "billing": {
    "amount_debited": 500.00,
    "remaining_balance": 4240.00
  }
}</div>

                <div class="code-title" style="margin-top:20px;">Query IPE Status (Free ₦0.00)</div>
                <div class="code-block">curl -X GET "https://myninverify.com/api/v1/ipe/status?tracking_id=0THLT9ZSHG6RFBB" \\
  -H "x-api-key: YOUR_API_KEY"</div>
            </div>
        </article>

        <!-- ENDPOINT 5: NIN VALIDATION -->
        <article class="endpoint-card" id="validation">
            <div class="endpoint-header">
                <div class="endpoint-title-row">
                    <span class="badge-method badge-post">POST</span>
                    <span class="endpoint-name">NIN Validation (No Record / Error Fix)</span>
                </div>
                <span class="badge-fee">₦850.00 / NIN</span>
            </div>
            <div class="endpoint-url-bar">
                <span>https://myninverify.com/api/v1/validation/submit</span>
            </div>
            <div class="endpoint-desc">
                Submits an 11-digit NIN for NIMC central validation resolving photo errors, SIM validation, bank validation, or modification mismatches.
            </div>
            <div class="endpoint-body">
                <div class="code-title">Request Body (JSON)</div>
                <div class="code-block">{
  "nin": "12345678901",
  "validation_type": "No record found"
}</div>
                <div class="code-title">cURL Example</div>
                <div class="code-block">curl -X POST https://myninverify.com/api/v1/validation/submit \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: YOUR_API_KEY" \\
  -d '{"nin": "12345678901", "validation_type": "No record found"}'</div>

                <div class="code-title">Success Response (HTTP 200)</div>
                <div class="code-block">{
  "success": true,
  "status": "PROCESSING",
  "nin": "12345678901",
  "reference": "VAL_1793630000",
  "reply": "NIN Validation submitted successfully. Non-refundable. Check status with /api/v1/validation/status.",
  "billing": {
    "amount_debited": 850.00,
    "remaining_balance": 3390.00
  }
}</div>

                <div class="code-title" style="margin-top:20px;">Query Validation Status (Free ₦0.00)</div>
                <div class="code-block">curl -X GET "https://myninverify.com/api/v1/validation/status?nin=12345678901" \\
  -H "x-api-key: YOUR_API_KEY"</div>
            </div>
        </article>

        <!-- ENDPOINT 6: PERSONALIZATION -->
        <article class="endpoint-card" id="personalization">
            <div class="endpoint-header">
                <div class="endpoint-title-row">
                    <span class="badge-method badge-post">POST</span>
                    <span class="endpoint-name">NIN Personalization Services</span>
                </div>
                <span class="badge-fee">₦250.00 / submission</span>
            </div>
            <div class="endpoint-url-bar">
                <span>https://myninverify.com/api/v1/personalization</span>
            </div>
            <div class="endpoint-desc">
                Generates and binds NIMC personalization records to a verified citizen tracking ID.
            </div>
            <div class="endpoint-body">
                <div class="code-title">Request Body (JSON)</div>
                <div class="code-block">{
  "tracking_id": "0THLT9ZSHG6RFBB",
  "slip_type": "premium"
}</div>
                <div class="code-title">cURL Example</div>
                <div class="code-block">curl -X POST https://myninverify.com/api/v1/personalization \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: YOUR_API_KEY" \\
  -d '{"tracking_id": "0THLT9ZSHG6RFBB", "slip_type": "premium"}'</div>

                <div class="code-title">Success Response (HTTP 200)</div>
                <div class="code-block">{
  "success": true,
  "status": "SUBMITTED",
  "personalization_id": "PER_1793631234",
  "tracking_id": "0THLT9ZSHG6RFBB",
  "reply": "Personalization submitted successfully. Check status with /api/v1/personalization/status.",
  "billing": {
    "amount_debited": 250.00,
    "remaining_balance": 3140.00
  }
}</div>
            </div>
        </article>

        <!-- ENDPOINT 7: WALLET & RATES -->
        <article class="endpoint-card" id="balance">
            <div class="endpoint-header">
                <div class="endpoint-title-row">
                    <span class="badge-method badge-get">GET</span>
                    <span class="endpoint-name">Check Wallet Balance &amp; Rates</span>
                </div>
                <span class="badge-fee">Free (₦0.00)</span>
            </div>
            <div class="endpoint-url-bar">
                <span>https://myninverify.com/api/v1/wallet/balance</span>
            </div>
            <div class="endpoint-desc">
                Returns the authenticated developer's live wallet balance and the exact pricing rates assigned to their account.
            </div>
            <div class="endpoint-body">
                <div class="code-title">cURL Example</div>
                <div class="code-block">curl -X GET https://myninverify.com/api/v1/wallet/balance \\
  -H "x-api-key: YOUR_API_KEY"</div>

                <div class="code-title">Response (HTTP 200)</div>
                <div class="code-block">{
  "success": true,
  "status": "COMPLETED",
  "wallet_balance": 5000.00,
  "currency": "NGN",
  "role": "agent",
  "rates": {
    "nin_verification": 130.00,
    "bvn_verification": 130.00,
    "phone_verification": 130.00,
    "demographic_verification": 130.00,
    "ipe_clearance": 500.00,
    "nin_validation": 850.00,
    "personalization": 250.00,
    "slip_redownload": 0.00
  }
}</div>
            </div>
        </article>

        <!-- SANDBOX TEST KEY -->
        <section class="card" id="tester">
            <div class="card-header">
                <div class="card-title-wrap">
                    <span class="card-eyebrow">Sandbox Environment</span>
                    <span class="card-title">Free Developer Test Key</span>
                </div>
                <span class="badge-fee">Zero Cost Testing</span>
            </div>
            <p style="font-size:12px; color:var(--text-muted); margin-bottom:12px;">
                You can test every endpoint on our live gateway immediately using our public demo key without debiting your real money.
            </p>
            <div class="key-box">
                <span class="key-text">mnv_test_demo_key_123</span>
                <button class="btn btn-emerald btn-sm" onclick="copyTextDirect('mnv_test_demo_key_123')">Copy</button>
            </div>
            <p style="font-size:11px; color:var(--emerald-400);">
                Provides a simulated balance of ₦25,000 for local development and postman testing.
            </p>
        </section>

        <!-- FOOTER & SUPPORT -->
        <footer class="footer">
            <div style="font-size:14px; font-weight:800; color:var(--text-main); margin-bottom:6px;">
                OFONITECH SOLUTIONZ
            </div>
            <p style="margin-bottom:8px;">Identity Verification Platform — myninverify.com</p>
            <p>Support: <a href="mailto:support@myninverify.com">support@myninverify.com</a> | WhatsApp Community: <a href="https://chat.whatsapp.com/DP21bGx0B263loVon1FBBT" target="_blank">Join Here</a></p>
            <p style="margin-top:14px; font-size:11px;">&copy; 2026 OFONITECH SOLUTIONZ. All rights reserved.</p>
        </footer>

    </div>

    <!-- SCRIPT FOR INTERACTIVITY & LOCAL STORAGE AUTO-POPULATE -->
    <script>
        // Auto-detect and populate user API key if signed in
        (function() {
            try {
                let userKey = null;
                let userEmail = '';
                for (let i = 0; i < localStorage.length; i++) {
                    const k = localStorage.key(i);
                    if (k && k.startsWith('sb-') && k.endsWith('-auth-token')) {
                        const raw = localStorage.getItem(k);
                        if (raw) {
                            const parsed = JSON.parse(raw);
                            const user = parsed.user || parsed;
                            userEmail = (user?.email || '').toLowerCase().trim();
                            if (user?.user_metadata?.api_key) userKey = user.user_metadata.api_key;
                            break;
                        }
                    }
                }

                // ADMIN-ONLY OVERVIEW VISIBILITY: Only brinoekanem@gmail.com can see this balance/overview
                const isAdminUser = (userEmail === 'brinoekanem@gmail.com');
                const overviewSection = document.getElementById('overview');
                const navOverviewLink = document.getElementById('navOverviewLink');
                if (isAdminUser) {
                    if (overviewSection) overviewSection.style.display = 'block';
                    if (navOverviewLink) navOverviewLink.style.display = 'inline-flex';
                } else {
                    if (overviewSection) overviewSection.style.display = 'none';
                    if (navOverviewLink) navOverviewLink.style.display = 'none';
                }

                // Pre-mapped account keys for immediate instant display
                if (userEmail === 'nwigwejoshua2@gmail.com') {
                    userKey = 'mnv_live_7af936d43669e321c17afaf4879cae9153816ad3a6db387d';
                }
                if (userEmail === 'ofonitechagency@gmail.com') {
                    userKey = 'mnv_live_846eb64d248c9b3e9fa7eedeb6cd04cadfeefcefe137d670';
                }

                if (!userKey) {
                    userKey = localStorage.getItem('user_api_key') || localStorage.getItem('mnv_api_key');
                }
                if (userKey) {
                    const el = document.getElementById('liveApiKeyText');
                    if (el) el.textContent = userKey;
                }
            } catch(e) {}
        })();

        function copyApiKey() {
            const el = document.getElementById('liveApiKeyText');
            if (!el) return;
            const text = el.textContent || el.innerText;
            navigator.clipboard.writeText(text.trim()).then(() => {
                alert('API Key copied to clipboard!');
            });
        }

        function copyTextDirect(text) {
            navigator.clipboard.writeText(text.trim()).then(() => {
                alert('Copied: ' + text);
            });
        }
    </script>
</body>
</html>
`;

// Replace HTML response in index.js cleanly using JSON.stringify
const routePrefix = 'if (url.pathname === "/developer/documentation"';
const routeIdx = content.indexOf(routePrefix);
if (routeIdx === -1) {
  console.error('Could not find routePrefix');
  process.exit(1);
}

const returnPrefix = 'return new Response(';
const returnIdx = content.indexOf(returnPrefix, routeIdx);
if (returnIdx === -1) {
  console.error('Could not find returnPrefix');
  process.exit(1);
}

const statusIdx = content.indexOf('status: 200', returnIdx);
if (statusIdx === -1) {
  console.error('Could not find status: 200');
  process.exit(1);
}

const commaIdx = content.lastIndexOf(',', statusIdx);
if (commaIdx === -1) {
  console.error('Could not find comma before status: 200');
  process.exit(1);
}

const beforeHtml = content.substring(0, returnIdx + returnPrefix.length);
const afterHtml = content.substring(commaIdx);

content = beforeHtml + JSON.stringify(newHtml) + afterHtml;
console.log('Successfully replaced HTML response');

// Update portal pricing for API users
const oldPricing = `        const isAdmin = (userRec?.role === 'admin') || (normalizedEmail === "brinoekanem@gmail.com");
        const isAgent = (userRec?.role === 'agent');

        let serviceCost = 0;
        if (isSlipDownload) {
          serviceCost = 0; // 0 extra charges for all slip downloads
        } else if (isAdmin) {
          serviceCost = 100; // Exact upstream API source cost (₦100)
        } else if (isAgent) {
          serviceCost = 150; // Agent rate (₦150)
        } else {
          serviceCost = 200; // Standard operator rate (₦200)
        }`;

const newPricing = `        const isAdmin = (userRec?.role === 'admin') || (normalizedEmail === "brinoekanem@gmail.com");
        const isApiUser = (userRec?.role === 'api_user') || (normalizedEmail === "ofonitechagency@gmail.com") || (normalizedEmail === "nwigwejoshua2@gmail.com");
        const isAgent = (userRec?.role === 'agent') && !isApiUser;

        let serviceCost = 0;
        if (isSlipDownload) {
          serviceCost = 0; // 0 extra charges for all slip downloads
        } else if (isAdmin) {
          serviceCost = 100; // Exact upstream API source cost (₦100)
        } else if (isApiUser) {
          serviceCost = 130; // API user rate (₦130)
        } else if (isAgent) {
          serviceCost = 150; // Agent rate (₦150)
        } else {
          serviceCost = 200; // Standard operator rate (₦200)
        }`;

const isCrlf = content.includes('\r\n');
const targetP = isCrlf ? oldPricing.replace(/\n/g, '\r\n') : oldPricing;
const replaceP = isCrlf ? newPricing.replace(/\n/g, '\r\n') : newPricing;

if (content.includes(targetP)) {
  content = content.replace(targetP, replaceP);
  console.log('Successfully updated portal verification pricing');
}


// 1. Alias verify.php, verify_data.php, nin_phone_verify.php
const oldVerify = `      if (
        (url.pathname === "/api/v1/verify/nin" ||
         url.pathname === "/api/v1/verify/bvn" ||
         url.pathname === "/api/v1/verify/phone" ||
         url.pathname === "/api/v1/verify/demographic") &&
        request.method === "POST"
      ) {
        try {
          const body = (await safeJson(request)) || {};
          let service = "nin";
          if (url.pathname.endsWith("/bvn")) service = "bvn";
          else if (url.pathname.endsWith("/phone")) service = "phone";
          else if (url.pathname.endsWith("/demographic")) service = "demographic";`;

const newVerify = `      if (
        (url.pathname === "/api/v1/verify/nin" ||
         url.pathname === "/api/v1/verify/bvn" ||
         url.pathname === "/api/v1/verify/phone" ||
         url.pathname === "/api/v1/verify/demographic" ||
         url.pathname === "/api/v1/verify.php" ||
         url.pathname === "/api/v1/verify_data.php" ||
         url.pathname === "/api/v1/nin_phone_verify.php") &&
        request.method === "POST"
      ) {
        try {
          const body = (await safeJson(request)) || {};
          let service = "nin";
          if (url.pathname.endsWith("/bvn")) service = "bvn";
          else if (url.pathname.endsWith("/phone") || url.pathname.includes("nin_phone_verify")) service = "phone";
          else if (url.pathname.endsWith("/demographic")) service = "demographic";
          else if (body.bvn) service = "bvn";
          else if (body.phone) service = "phone";`;

const matchAndReplace = (targetStr, replStr) => {
  const normT = isCrlf ? targetStr.replace(/\n/g, '\r\n') : targetStr.replace(/\r\n/g, '\n');
  const normR = isCrlf ? replStr.replace(/\n/g, '\r\n') : replStr.replace(/\r\n/g, '\n');
  if (content.includes(normT)) {
    content = content.replace(normT, normR);
    return true;
  }
  return false;
};

if (matchAndReplace(oldVerify, newVerify)) {
  console.log('Successfully aliased verify.php, verify_data.php, and nin_phone_verify.php');
}

// 2. Alias IPE submission (.php)
const oldIpeSubmit = `      if (url.pathname === "/api/v1/ipe/submit" && request.method === "POST") {`;
const newIpeSubmit = `      if ((url.pathname === "/api/v1/ipe/submit" ||
           url.pathname === "/api/v1/modification_ipe.php" ||
           url.pathname === "/api/v1/ipe_clearance.php" ||
           url.pathname === "/api/v1/ipe_special.php") && request.method === "POST") {`;
if (matchAndReplace(oldIpeSubmit, newIpeSubmit)) {
  console.log('Successfully aliased IPE submit endpoints');
}

// 3. Alias IPE status (.php)
const oldIpeStatus = `      if (url.pathname === "/api/v1/ipe/status" && (request.method === "GET" || request.method === "POST")) {`;
const newIpeStatus = `      if ((url.pathname === "/api/v1/ipe/status" ||
           url.pathname === "/api/v1/modification_ipe_status.php" ||
           url.pathname === "/api/v1/ipe_clearance_status.php" ||
           url.pathname === "/api/v1/ipe_special_status.php" ||
           url.pathname === "/api/v1/ipe_status.php") && (request.method === "GET" || request.method === "POST")) {`;
if (matchAndReplace(oldIpeStatus, newIpeStatus)) {
  console.log('Successfully aliased IPE status endpoints');
}

// 4. Alias NIN validation submit (.php)
const oldValSubmit = `      if (url.pathname === "/api/v1/validation/submit" && request.method === "POST") {`;
const newValSubmit = `      if ((url.pathname === "/api/v1/validation/submit" ||
           url.pathname === "/api/v1/nin_validation.php") && request.method === "POST") {`;
if (matchAndReplace(oldValSubmit, newValSubmit)) {
  console.log('Successfully aliased NIN validation submit endpoint');
}

// 5. Alias NIN validation status (.php)
const oldValStatus = `      if (url.pathname === "/api/v1/validation/status" && (request.method === "GET" || request.method === "POST")) {`;
const newValStatus = `      if ((url.pathname === "/api/v1/validation/status" ||
           url.pathname === "/api/v1/nin_validation_status.php" ||
           url.pathname === "/api/v1/validation_status.php") && (request.method === "GET" || request.method === "POST")) {`;
if (matchAndReplace(oldValStatus, newValStatus)) {
  console.log('Successfully aliased NIN validation status endpoint');
}

// 6. Alias Personalization submit (.php)
const oldPersSubmit = `      if ((url.pathname === "/api/v1/personalization" || url.pathname === "/api/v1/personalization/submit") && request.method === "POST") {`;
const newPersSubmit = `      if ((url.pathname === "/api/v1/personalization" ||
           url.pathname === "/api/v1/personalization/submit" ||
           url.pathname === "/api/v1/personalization.php") && request.method === "POST") {`;
if (matchAndReplace(oldPersSubmit, newPersSubmit)) {
  console.log('Successfully aliased Personalization submit endpoint');
}

// 7. Alias Personalization status (.php and v2)
const oldPersStatus = `      if ((url.pathname === "/api/v1/personalization/status" || url.pathname === "/api/v1/personalization-status") && (request.method === "GET" || request.method === "POST")) {`;
const newPersStatus = `      if ((url.pathname === "/api/v1/personalization/status" ||
           url.pathname === "/api/v1/personalization-status" ||
           url.pathname === "/api/v1/personalization_status.php" ||
           url.pathname === "/api/v1/v2/personalization_status.php") && (request.method === "GET" || request.method === "POST")) {`;
if (matchAndReplace(oldPersStatus, newPersStatus)) {
  console.log('Successfully aliased Personalization status endpoints');
}

fs.writeFileSync(targetPath, content, 'utf8');
console.log('All changes written to index.js successfully!');
