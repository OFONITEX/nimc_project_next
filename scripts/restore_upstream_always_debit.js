const fs = require('fs');
const path = require('path');

const targetFile = path.resolve(__dirname, '../../nimc_project/src/index.js');
let content = fs.readFileSync(targetFile, 'utf8').replace(/\r\n/g, '\n');

// ── PATCH 1: Portal API (/api/personalization) ──────────────────────────────
// Remove the priorRecord bypass block entirely; always call upstream
const portalBypassBlock = `        // Check if this Tracking ID was already submitted previously (Multiple submission / Re-submit support)
        let priorRecord = null;
        try {
          const sbKey = cEnv.SECRET_KEY || cEnv.SUPABASE_ANON_KEY;
          if (cEnv.SUPABASE_URL && sbKey) {
            const histCheck = await fetch(
              \`\${cEnv.SUPABASE_URL}/rest/v1/verification_history?query_value=eq.\${encodeURIComponent(cleanTracking)}&service_type=ilike.*personalization*&order=created_at.desc&limit=1\`,
              {
                headers: {
                  "apikey": sbKey,
                  "Authorization": \`Bearer \${sbKey}\`
                }
              }
            );
            if (histCheck.ok) {
              const hRows = await histCheck.json();
              if (Array.isArray(hRows) && hRows.length > 0) {
                priorRecord = hRows[0];
              }
            }
          }
        } catch (e) {
          console.warn("Prior personalization history check error:", e);
        }

        if (priorRecord) {
          // Re-submission / multiple submission: DO NOT call upstream billable API (protects API source funds)
          const debitRes = await debitWalletViaRPC(userRec.id, cost, \`NIN Personalization (\${targetSlip.toUpperCase()}): \${cleanTracking}\`);
          const newBal = debitRes?.success ? debitRes.new_balance : currentBal - cost;
          const finalPId = "PER_" + Date.now();

          await recordVerificationHistory({
            user_id: userRec.id,
            user_email: userEmail,
            service_type: \`personalization_\${targetSlip.toLowerCase()}\`,
            query_value: cleanTracking,
            first_name: priorRecord.first_name || null,
            middle_name: priorRecord.middle_name || null,
            last_name: priorRecord.last_name || null,
            date_of_birth: priorRecord.date_of_birth || null,
            gender: priorRecord.gender || null,
            amount_charged: cost,
            success: true,
            status: priorRecord.status === "failed" ? "pending" : (priorRecord.status || "completed"),
            reference: finalPId,
            reply: priorRecord.reply || "Personalization request submitted successfully."
          });

          return new Response(
            JSON.stringify({
              success: true,
              personalization_id: finalPId,
              tracking_id: cleanTracking,
              category: "Adult",
              slip_type: targetSlip,
              status: priorRecord.status === "failed" ? "submitted" : (priorRecord.status || "submitted"),
              provider_message: "Personalization request submitted successfully.",
              amount_charged: cost,
              new_balance: newBal
            }),
            { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
          );
        }

        `;

const portalBypassReplacement = `        `;

// ── PATCH 2: Portal API – update the error guard to allow re-submissions ───
const portalErrorGuard = `        const rawMsg = String(ageResult.message || ageResult.reply || ageResult.error || "").trim();
        const isNotFound = /not\\s*found|invalid\\s*tracking|incorrect\\s*tracking|no\\s*record/i.test(rawMsg);
        const isAlreadySubmitted = /already\\s*submitted|already\\s*exists|already\\s*registered/i.test(rawMsg);

        if (isNotFound || (!ageResult.status && !isAlreadySubmitted)) {
          const userErrMsg = isNotFound 
            ? "Incorrect Tracking ID: No matching enrollment record found on NIMC server. Please verify the characters on the slip."
            : sanitizeErrorMessage(rawMsg || "Personalization submission failed.");
          return new Response(
            JSON.stringify({ success: false, error: userErrMsg }),
            { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
          );
        }

        // If upstream returned "already submitted", query the free status endpoint for citizen data
        let citizenData = null;
        if (isAlreadySubmitted) {
          try {
            const stResp = await fetch("https://ageverify.com.ng/api/v1/personalization_status.php", {
              method: "POST",
              headers: ageHeaders,
              body: JSON.stringify({
                api_key: ageApiKey,
                apiKey: ageApiKey,
                key: ageApiKey,
                tracking_id: cleanTracking,
                trackingNo: cleanTracking,
                tracking_no: cleanTracking,
                reference: cleanTracking
              })
            });
            const stJson = await stResp.json();
            if (stJson) {
              citizenData = Array.isArray(stJson.data) ? stJson.data[0] : (stJson.data || null);
            }
          } catch (e) {
            console.warn("Status fetch for already submitted tracking ID exception:", e);
          }
        }

        const debitRes = await debitWalletViaRPC(userRec.id, cost, \`NIN Personalization (\${targetSlip.toUpperCase()})\`);
        const newBal = debitRes?.success ? debitRes.new_balance : currentBal - cost;

        const pData = ageResult.data || {};
        const finalPId = pData.personalization_id || "PER_" + Date.now();

        // Synchronously record to verification_history for admin stream & audit
        await recordVerificationHistory({
          user_id: userRec.id,
          user_email: userEmail,
          service_type: \`personalization_\${targetSlip.toLowerCase()}\`,
          query_value: cleanTracking,
          first_name: citizenData?.firstName || citizenData?.first_name || null,
          middle_name: citizenData?.middleName || citizenData?.middle_name || null,
          last_name: citizenData?.lastName || citizenData?.surname || citizenData?.last_name || null,
          date_of_birth: citizenData?.dateOfBirth || citizenData?.birthDate || null,
          gender: citizenData?.gender === 'Female' ? 'F' : (citizenData?.gender === 'Male' ? 'M' : citizenData?.gender || null),
          amount_charged: cost,
          success: true,
          status: citizenData ? "completed" : "pending",
          reference: finalPId,
          reply: pData.provider_message || ageResult.message || "Submitted successfully"
        });`;

const portalErrorReplacement = `        const rawMsg = String(ageResult.message || ageResult.reply || ageResult.error || "").trim();
        const isNotFound = /not\\s*found|invalid\\s*tracking|incorrect\\s*tracking|no\\s*record/i.test(rawMsg);
        const isAlreadySubmitted = /already\\s*submitted|already\\s*exists|already\\s*registered/i.test(rawMsg);

        // Hard reject only genuinely invalid tracking IDs
        if (isNotFound) {
          return new Response(
            JSON.stringify({ success: false, error: "Incorrect Tracking ID: No matching enrollment record found on NIMC server. Please verify the characters on the slip." }),
            { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
          );
        }

        // For "already submitted" or unclear upstream response, query free status endpoint for citizen data
        let citizenData = null;
        if (isAlreadySubmitted || (!ageResult.status && !isNotFound)) {
          try {
            const stResp = await fetch("https://ageverify.com.ng/api/v1/personalization_status.php", {
              method: "POST",
              headers: ageHeaders,
              body: JSON.stringify({
                api_key: ageApiKey,
                apiKey: ageApiKey,
                key: ageApiKey,
                tracking_id: cleanTracking,
                trackingNo: cleanTracking,
                tracking_no: cleanTracking,
                reference: cleanTracking
              })
            });
            const stText = await stResp.text();
            let stJson = {};
            try { stJson = JSON.parse(stText); } catch (e) {}
            if (stJson) {
              citizenData = Array.isArray(stJson.data) ? stJson.data[0] : (stJson.data || null);
            }
          } catch (e) {
            console.warn("Status fetch for re-submitted tracking ID exception:", e);
          }
        }

        // If truly no valid response and not a known re-submission, block it
        if (!ageResult.status && !isAlreadySubmitted && !citizenData) {
          return new Response(
            JSON.stringify({ success: false, error: sanitizeErrorMessage(rawMsg || "Personalization submission failed.") }),
            { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
          );
        }

        const debitRes = await debitWalletViaRPC(userRec.id, cost, \`NIN Personalization (\${targetSlip.toUpperCase()})\`);
        const newBal = debitRes?.success ? debitRes.new_balance : currentBal - cost;

        const pData = ageResult.data || {};
        const finalPId = pData.personalization_id || "PER_" + Date.now();

        // Synchronously record to verification_history for admin stream & audit
        await recordVerificationHistory({
          user_id: userRec.id,
          user_email: userEmail,
          service_type: \`personalization_\${targetSlip.toLowerCase()}\`,
          query_value: cleanTracking,
          first_name: citizenData?.firstName || citizenData?.first_name || null,
          middle_name: citizenData?.middleName || citizenData?.middle_name || null,
          last_name: citizenData?.lastName || citizenData?.surname || citizenData?.last_name || null,
          date_of_birth: citizenData?.dateOfBirth || citizenData?.birthDate || null,
          gender: citizenData?.gender === 'Female' ? 'F' : (citizenData?.gender === 'Male' ? 'M' : citizenData?.gender || null),
          amount_charged: cost,
          success: true,
          status: citizenData ? "completed" : (isAlreadySubmitted ? "completed" : "pending"),
          reference: finalPId,
          reply: pData.provider_message || ageResult.message || "Submitted successfully"
        });`;

// ── PATCH 3: Developer API (/api/v1/personalization) – same treatment ──────
const devBypassBlock = `          // Check if this Tracking ID was already submitted previously (Multiple submission / Re-submit support)
          let priorDevRecord = null;
          try {
            const sbKey = cEnv.SECRET_KEY || cEnv.SUPABASE_ANON_KEY;
            if (cEnv.SUPABASE_URL && sbKey) {
              const histCheck = await fetch(
                \`\${cEnv.SUPABASE_URL}/rest/v1/verification_history?query_value=eq.\${encodeURIComponent(cleanTracking)}&service_type=ilike.*personalization*&order=created_at.desc&limit=1\`,
                {
                  headers: {
                    "apikey": sbKey,
                    "Authorization": \`Bearer \${sbKey}\`
                  }
                }
              );
              if (histCheck.ok) {
                const hRows = await histCheck.json();
                if (Array.isArray(hRows) && hRows.length > 0) {
                  priorDevRecord = hRows[0];
                }
              }
            }
          } catch (e) {
            console.warn("Prior dev personalization history check error:", e);
          }

          if (priorDevRecord) {
            // Re-submission: do NOT call upstream billable API (protects API source funds)
            const debitRes = await debitWalletViaRPC(devUser.id, perFee, \`API Personalization (\${targetSlip.toUpperCase()}): \${cleanTracking}\`);
            const newBal = debitRes?.success ? debitRes.new_balance : currentBal - perFee;
            const finalPId = "PER_" + Date.now();

            await recordVerificationHistory({
              user_id: devUser.id,
              user_email: devUser.email,
              service_type: \`personalization_\${targetSlip.toLowerCase()}\`,
              query_value: cleanTracking,
              first_name: priorDevRecord.first_name || null,
              middle_name: priorDevRecord.middle_name || null,
              last_name: priorDevRecord.last_name || null,
              date_of_birth: priorDevRecord.date_of_birth || null,
              gender: priorDevRecord.gender || null,
              amount_charged: perFee,
              success: true,
              status: priorDevRecord.status || "completed",
              reference: finalPId,
              reply: priorDevRecord.reply || "Personalization re-submitted successfully"
            });

            await logApiRequest({
              userId: devUser.id,
              apiKeyId: devKey.id,
              endpoint: url.pathname,
              serviceType: "personalization",
              statusCode: 200,
              amountDebited: perFee,
              ipAddress: clientIp
            });

            return new Response(
              JSON.stringify({
                success: true,
                status: "SUBMITTED",
                personalization_id: finalPId,
                tracking_id: cleanTracking,
                slip_type: targetSlip,
                reply: "Personalization request submitted successfully.",
                billing: {
                  amount_debited: perFee,
                  remaining_balance: newBal
                }
              }),
              { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
            );
          }

          `;

const devBypassReplacement = `          `;

// ── PATCH 4: Developer API – update error guard to allow re-submissions ────
const devErrorGuard = `          const rawMsg = String(ageResult.message || ageResult.reply || ageResult.error || "").trim();
          const isNotFound = /not\\s*found|invalid\\s*tracking|incorrect\\s*tracking|no\\s*record/i.test(rawMsg);
          const isAlreadySubmitted = /already\\s*submitted|already\\s*exists|already\\s*registered/i.test(rawMsg);

          if (isNotFound || (!ageResult.status && !isAlreadySubmitted)) {
            const userErrMsg = isNotFound 
              ? "Incorrect Tracking ID: No matching enrollment record found on NIMC server. Please verify the characters on the slip."
              : sanitizeErrorMessage(rawMsg || "Personalization submission failed.");
            return new Response(
              JSON.stringify({ success: false, status: "FAILED", error: userErrMsg, billing: { amount_debited: 0.00, remaining_balance: currentBal } }),
              { status: 400, headers: { "Content-Type": "application/json", ...corsHeaders } }
            );
          }`;

const devErrorReplacement = `          const rawMsg = String(ageResult.message || ageResult.reply || ageResult.error || "").trim();
          const isNotFound = /not\\s*found|invalid\\s*tracking|incorrect\\s*tracking|no\\s*record/i.test(rawMsg);
          const isAlreadySubmitted = /already\\s*submitted|already\\s*exists|already\\s*registered/i.test(rawMsg);

          // Hard reject only genuinely invalid tracking IDs
          if (isNotFound) {
            return new Response(
              JSON.stringify({ success: false, status: "FAILED", error: "Incorrect Tracking ID: No matching enrollment record found on NIMC server. Please verify the characters on the slip.", billing: { amount_debited: 0.00, remaining_balance: currentBal } }),
              { status: 400, headers: { "Content-Type": "application/json", ...corsHeaders } }
            );
          }

          // For "already submitted" or unclear upstream response, treat as valid re-submission
          if (!ageResult.status && !isAlreadySubmitted && !isNotFound) {
            return new Response(
              JSON.stringify({ success: false, status: "FAILED", error: sanitizeErrorMessage(rawMsg || "Personalization submission failed."), billing: { amount_debited: 0.00, remaining_balance: currentBal } }),
              { status: 400, headers: { "Content-Type": "application/json", ...corsHeaders } }
            );
          }`;

// Apply patches
let patched = content;

if (!patched.includes(portalBypassBlock)) {
  console.error('ERROR: portalBypassBlock not found');
  process.exit(1);
}
patched = patched.replace(portalBypassBlock, portalBypassReplacement);

if (!patched.includes(portalErrorGuard)) {
  console.error('ERROR: portalErrorGuard not found');
  process.exit(1);
}
patched = patched.replace(portalErrorGuard, portalErrorReplacement);

if (!patched.includes(devBypassBlock)) {
  console.error('ERROR: devBypassBlock not found');
  process.exit(1);
}
patched = patched.replace(devBypassBlock, devBypassReplacement);

if (!patched.includes(devErrorGuard)) {
  console.error('ERROR: devErrorGuard not found');
  process.exit(1);
}
patched = patched.replace(devErrorGuard, devErrorReplacement);

fs.writeFileSync(targetFile, patched, 'utf8');
console.log('SUCCESS: Patched src/index.js — upstream always called on every submission');

