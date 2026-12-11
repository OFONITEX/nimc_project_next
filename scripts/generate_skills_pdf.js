const fs = require('fs');
const path = require('path');
const { jsPDF } = require('jspdf');

function createSkillsPdf() {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 210
  const pageHeight = doc.internal.pageSize.getHeight(); // 297
  const margin = 14;
  const contentWidth = pageWidth - (margin * 2);

  let currentY = margin;

  // Helper for adding new page with header/footer
  function checkPageBreak(requiredHeight) {
    if (currentY + requiredHeight > pageHeight - 18) {
      doc.addPage();
      currentY = margin;
      drawPageHeader();
    }
  }

  function drawPageHeader() {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(120, 120, 120);
    doc.text('NIMC Identity Platform — Admin Portal & Operational Skills Guide (admin.myninverify.com)', margin, 10);
    doc.setDrawColor(220, 220, 220);
    doc.setLineWidth(0.3);
    doc.line(margin, 11.5, pageWidth - margin, 11.5);
    currentY = 16;
  }

  // Cover / Header Banner
  doc.setFillColor(0, 77, 46); // NIMC Deep Green #004D2E
  doc.rect(margin, currentY, contentWidth, 26, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(255, 255, 255);
  doc.text('NIMC ADMIN PORTAL & OPERATIONAL SKILLS', margin + 6, currentY + 10);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(200, 235, 215);
  doc.text('Executive Reference & Architecture Runbook | admin.myninverify.com', margin + 6, currentY + 18);

  currentY += 32;

  // Function to draw section header
  function drawSectionTitle(number, title) {
    checkPageBreak(14);
    doc.setFillColor(240, 248, 243);
    doc.roundedRect(margin, currentY - 4.5, contentWidth, 8, 1.5, 1.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(0, 105, 55);
    doc.text(`${number}. ${title.toUpperCase()}`, margin + 3, currentY + 1.2);
    currentY += 8;
  }

  function drawParagraph(text, fontStyle = 'normal', size = 8.8, color = [40, 40, 40]) {
    doc.setFont('helvetica', fontStyle);
    doc.setFontSize(size);
    doc.setTextColor(color[0], color[1], color[2]);
    const lines = doc.splitTextToSize(text, contentWidth);
    checkPageBreak(lines.length * 4.2 + 2);
    doc.text(lines, margin, currentY);
    currentY += lines.length * 4.2 + 2;
  }

  function drawBullet(title, desc) {
    checkPageBreak(8);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(20, 20, 20);
    doc.text(`•  ${title}: `, margin + 2, currentY);
    const titleWidth = doc.getTextWidth(`•  ${title}: `);
    
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(60, 60, 60);
    const remainingWidth = contentWidth - titleWidth - 2;
    const descLines = doc.splitTextToSize(desc, remainingWidth);
    doc.text(descLines, margin + 2 + titleWidth, currentY);
    currentY += Math.max(1, descLines.length) * 4.2 + 1.5;
  }

  // 1. Executive Summary & Architecture
  drawSectionTitle('1', 'Portal Architecture & Domain Topology');
  drawParagraph(
    'The NIMC Identity Verification Platform operates under a unified Cloudflare Global Edge Worker serving dual hostnames. Dedicated routing splits consumer identity workflows from high-privilege administrative functions:'
  );
  drawBullet('admin.myninverify.com', 'Dedicated Super Admin gateway with role verification, custom pricing overrides, agent onboarding, and raw transaction logs.');
  drawBullet('myninverify.com', 'Public-facing user portal for citizen verifications, IPE clearances, NIN validations, and wallet auto-funding.');
  drawBullet('Cloudflare Worker (src/index.js)', 'Executes host-header matching, enforces edge rate limiting (10 req/min/IP), and bridges Next.js static bundles with Supabase.');

  currentY += 2;

  // 2. Super Administrator Identity
  drawSectionTitle('2', 'Super Administrator Governance (brinoekanem@gmail.com)');
  drawParagraph(
    'The administrative security model strictly designates brinoekanem@gmail.com as the protected Super Administrator. Both frontend UI components and backend server routes enforce normalized case-insensitive email matching:'
  );
  drawBullet('Authorization Logic', "const isAdmin = email.toLowerCase().trim() === 'brinoekanem@gmail.com' || role === 'admin';");
  drawBullet('Protection Guardrail', 'Automated migrations, scripts, and cron jobs are strictly forbidden from altering or resetting the Super Admin account or wallet.');
  drawBullet('Privileges', 'Full access to all citizen lookup logs, manual wallet credit/debit RPC procedures, agent pricing configuration, and API key management.');

  currentY += 2;

  // 3. Pricing Matrix Table
  drawSectionTitle('3', 'Tiered Role & Pricing Matrix');
  drawParagraph('The platform operates a 3-tier pricing hierarchy. Rates are deducted automatically from user wallets upon successful verification:');

  // Table
  checkPageBreak(38);
  const colX = [margin, margin + 45, margin + 85, margin + 130];
  const colWidths = [45, 40, 45, contentWidth - 130];
  const tableHeaders = ['Service / Verification', 'Super Admin', 'Registered Agent', 'Standard Operator'];
  const tableRows = [
    ['NIN Verification (NIN / Phone)', '₦100', '₦150', '₦200'],
    ['Personalization Slip', '₦150', '₦300', '₦1,000'],
    ['IPE Clearance', '₦350', '₦600', '₦1,500'],
    ['Special / Modification IPE', '₦500', '₦1,500', '₦2,000'],
    ['NIN Validation', '₦750', '₦1,000', '₦1,500'],
    ['BVN Retrieval', '₦200', '₦250', '₦300']
  ];

  // Header row
  doc.setFillColor(0, 105, 55);
  doc.rect(margin, currentY, contentWidth, 6.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(255, 255, 255);
  tableHeaders.forEach((h, i) => {
    doc.text(h, colX[i] + 2, currentY + 4.5);
  });
  currentY += 6.5;

  // Body rows
  tableRows.forEach((row, rIdx) => {
    doc.setFillColor(rIdx % 2 === 0 ? 250 : 242, rIdx % 2 === 0 ? 252 : 245, rIdx % 2 === 0 ? 250 : 242);
    doc.rect(margin, currentY, contentWidth, 5.2, 'F');
    doc.setDrawColor(230, 230, 230);
    doc.setLineWidth(0.2);
    doc.rect(margin, currentY, contentWidth, 5.2, 'S');

    doc.setFont('helvetica', rIdx === 0 ? 'bold' : 'normal');
    doc.setFontSize(8);
    doc.setTextColor(30, 30, 30);
    row.forEach((cell, cIdx) => {
      if (cIdx === 1) doc.setFont('helvetica', 'bold');
      else if (cIdx > 1) doc.setFont('helvetica', 'normal');
      doc.text(cell, colX[cIdx] + 2, currentY + 3.8);
    });
    currentY += 5.2;
  });

  currentY += 4;

  // 4. Cloudflare Worker Subdomain Routing
  drawSectionTitle('4', 'Cloudflare Subdomain Routing & Worker Config');
  drawBullet('Wrangler Configuration', 'wrangler.jsonc explicitly registers admin.myninverify.com/* alongside myninverify.com/* under zone myninverify.com.');
  drawBullet('Worker Rewriting', 'src/index.js inspects request.headers.get("host"). Subdomain requests matching admin.* on root path are rewritten internally to /admin.');
  drawBullet('Static Assets Binding', 'Assets binding (run_worker_first: true) ensures edge worker handles authorization and API routing before falling back to ./dist.');

  currentY += 2;

  // 5. Agent Onboarding & Governance
  drawSectionTitle('5', 'Agent Onboarding & Dynamic Pricing Overrides');
  drawBullet('Onboarding Form', 'AddAgentForm.tsx allows Super Admin to look up registered users by email and promote them to agent or operator.');
  drawBullet('Custom Overrides', 'Supports setting agent_nin_price and agent_bvn_price columns in public.users to customize per-agent billing.');
  drawBullet('Real-Time Invalidation', 'Updates trigger RTK Query tag invalidations (AdminUsers, User) ensuring zero-delay pricing updates across active sessions.');

  currentY += 2;

  // 6. Financial Auditing & Wallet Adjustments
  drawSectionTitle('6', 'Financial Governance & Wallet Controls');
  drawBullet('Stored Procedure', 'Manual credits invoke credit_wallet(p_user_id, p_amount, p_payment_ref, p_user_email) ensuring atomic balance updates.');
  drawBullet('Auditing Ledger', 'Every credit, debit, transfer, and refund is logged immutably in public.deposits and verification_history.');
  drawBullet('Zero-Balance Shield', 'Platform checks wallet balance pre-flight before dispatching billable calls to external NIMC/AgeVerify gateways.');

  currentY += 2;

  // 7. Verification Inspection & NDPA 2023 Compliance
  drawSectionTitle('7', 'Verification Monitoring & NDPA 2023 Compliance');
  drawBullet('Non-Retention of Raw NINs', 'Adheres to NDPA 2023: raw 11-digit NINs are never permanently stored in standalone database columns; embedded only in encrypted reply payloads.');
  drawBullet('PII Masking', 'Citizen phone numbers and NINs are masked in operator views to prevent unauthorized data replication.');
  drawBullet('24h Free Re-Download', 'Verifications completed within the preceding 24 hours are cached in verification_history, allowing free PDF re-generation without double debits.');

  currentY += 2;

  // 8. Dual-Workspace Synchronization
  drawSectionTitle('8', 'Dual-Workspace Synchronization & Deployment');
  drawBullet('Workspace Architecture', 'nimc_project_next serves as active Next.js development workspace; nimc_project is the Cloudflare deployment root.');
  drawBullet('Pre-Flight Checks', 'node .agents/skills/safe-edit/scripts/verify-syntax.js validates TypeScript definitions and Worker syntax.');
  drawBullet('Sync Workflow', 'node .agents/skills/safe-edit/scripts/sync-workspaces.js synchronizes components, app, lib, schemas, and public assets.');
  drawBullet('Cloudflare Deployment', 'cd ../nimc_project && npm run build && wrangler deploy publishes compiled static assets and worker code.');

  currentY += 2;

  // 9. Incident Runbooks & Troubleshooting
  drawSectionTitle('9', 'Operational Troubleshooting Runbook');
  drawBullet('HTTP 401 Unauthorized', 'Check Supabase session validity. For server-side local routes, verify getDevAdminToken() generates active OTP session for brinoekanem@gmail.com.');
  drawBullet('HTTP 500 Module Missing', 'Clear corrupted Next.js build cache: taskkill /F /IM node.exe && Remove-Item -Recurse -Force .next, out && npm run dev.');
  drawBullet('PGRST204 Column Error', 'Columns not present in public.users schema cache must be persisted in auth.users user_metadata via supabase.auth.admin.updateUserById.');

  // Add Page Numbers to all pages
  const totalPages = doc.internal.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(140, 140, 140);
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - margin - 18, pageHeight - 8);
    doc.text('Confidential — NIMC Administrative Operations Runbook', margin, pageHeight - 8);
    doc.setDrawColor(220, 220, 220);
    doc.setLineWidth(0.2);
    doc.line(margin, pageHeight - 11, pageWidth - margin, pageHeight - 11);
  }

  return Buffer.from(doc.output('arraybuffer'));
}

const pdfBuffer = createSkillsPdf();

// Save to workspace root
const outPath1 = path.resolve(__dirname, '../admin-portal-skills-summary.pdf');
fs.writeFileSync(outPath1, pdfBuffer);
console.log(`[Generated] Workspace PDF: ${outPath1} (${pdfBuffer.length} bytes)`);

// Save to brain artifacts directory
const brainDir = 'C:\\Users\\REG\\.gemini\\antigravity\\brain\\d867fc05-5b97-4ce7-8701-bbbb2c350245';
if (fs.existsSync(brainDir)) {
  const outPath2 = path.join(brainDir, 'admin-portal-skills-summary.pdf');
  fs.writeFileSync(outPath2, pdfBuffer);
  console.log(`[Generated] Brain Artifact PDF: ${outPath2} (${pdfBuffer.length} bytes)`);
}

