// [GUARDRAIL: verification_slips_pdf] — Locked by guardrails.manifest.json. Run `npm run guardrails:open -- verification_slips_pdf` before editing.
import { NextRequest, NextResponse } from 'next/server';

function extractTargetPdfUrl(rawInput: string | null, origin: string): string | null {
  if (!rawInput || typeof rawInput !== 'string') return null;
  let current = rawInput.trim().replace(/^["']|["']$/g, '');
  for (let i = 0; i < 5; i++) {
    if (
      current.startsWith('%2F') ||
      current.startsWith('http%3A') ||
      current.startsWith('https%3A') ||
      current.includes('%3A%2F%2F')
    ) {
      try {
        current = decodeURIComponent(current);
      } catch (e) {}
    }
    if (current.includes('/api/download-pdf') || current.includes('/api/download-slip')) {
      try {
        const dummy = new URL(current, origin || 'https://myninverify.com');
        const refTok = dummy.searchParams.get('ref');
        if (refTok) {
          try {
            const dec = atob(refTok.replace(/-/g, '+').replace(/_/g, '/'));
            if (dec) {
              current = dec.trim();
              continue;
            }
          } catch (e) {}
        }
        const inner = dummy.searchParams.get('url');
        if (inner) {
          current = inner.trim();
          continue;
        }
      } catch (e) {}
    }
    const match = current.match(/[?&]url=([^&]+)/);
    if (match && match[1]) {
      try {
        current = decodeURIComponent(match[1]).trim();
        continue;
      } catch (e) {}
    }
    break;
  }
  if (current.startsWith('/')) {
    current = 'https://ageverify.com.ng' + current;
  }
  if (current.startsWith('http://') || current.startsWith('https://')) {
    return current;
  }
  return null;
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    let rawInput = searchParams.get('url');
    const refParam = searchParams.get('ref');
    const trackingId = searchParams.get('tracking_id') || searchParams.get('trackingNo');

    if (!rawInput && refParam) {
      try {
        const decoded = atob(refParam.replace(/-/g, '+').replace(/_/g, '/'));
        if (new URL(decoded).hostname.endsWith('ageverify.com.ng')) {
          rawInput = decoded;
        }
      } catch (e) {}
    }

    const rawFileName = searchParams.get('filename');
    const fileName = rawFileName && rawFileName.trim() ? rawFileName.trim() : 'NIN_Personalized_Slip.pdf';

    if (!rawInput && !trackingId) {
      return NextResponse.json({ success: false, error: 'Missing slip url or tracking_id parameter.' }, { status: 400 });
    }

    let targetUrl = rawInput ? extractTargetPdfUrl(rawInput, request.nextUrl.origin) : null;

    // Helper to fetch upstream resource
    const fetchUpstream = async (urlToFetch: string) => {
      return await fetch(urlToFetch, {
        method: 'GET',
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,application/pdf,*/*;q=0.8',
        },
      });
    };

    let upstreamResp: Response | null = null;
    if (targetUrl) {
      upstreamResp = await fetchUpstream(targetUrl);
    }

    // If targetUrl is expired (410) or missing, and trackingId is available:
    // Auto-refresh status from provider to get an active, non-expired download link seamlessly
    if ((!upstreamResp || !upstreamResp.ok || upstreamResp.status === 410) && trackingId) {
      try {
        const statusReqUrl = new URL('/api/personalization-status', request.nextUrl.origin);
        const stRes = await fetch(statusReqUrl.toString(), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tracking_id: trackingId }),
        });
        if (stRes.ok) {
          const stJson = await stRes.json();
          const freshRawUrl = stJson.download_url || stJson.pdf_url || stJson.data?.download_url;
          if (freshRawUrl) {
            const freshTarget = extractTargetPdfUrl(freshRawUrl, request.nextUrl.origin);
            if (freshTarget && freshTarget !== targetUrl) {
              targetUrl = freshTarget;
              upstreamResp = await fetchUpstream(targetUrl);
            }
          }
        }
      } catch (refreshErr) {
        console.warn('Auto-refresh token on 410 failed:', refreshErr);
      }
    }

    if (!upstreamResp || !upstreamResp.ok) {
      if (upstreamResp && upstreamResp.status === 410) {
        return NextResponse.json(
          {
            success: false,
            expired: true,
            error: 'Download token expired. Please click "Check Status & Get Slip" to generate a fresh link.',
          },
          { status: 410 }
        );
      }
      return NextResponse.json(
        { success: false, error: `Upstream gateway returned HTTP ${upstreamResp?.status || 502}` },
        { status: 502 }
      );
    }

    const contentType = (upstreamResp.headers.get('content-type') || '').toLowerCase();
    const arrayBuffer = await upstreamResp.arrayBuffer();

    // Check if the response is HTML (AgeVerify exact slip template)
    const isHtml =
      contentType.includes('text/html') ||
      contentType.includes('text/plain') ||
      new TextDecoder().decode(arrayBuffer.slice(0, 50)).trim().toLowerCase().startsWith('<!') ||
      new TextDecoder().decode(arrayBuffer.slice(0, 50)).trim().toLowerCase().startsWith('<html');

    if (isHtml) {
      // Serve authentic HTML document with permissive CORS so html2pdf and print window work cleanly
      return new Response(arrayBuffer, {
        status: 200,
        headers: {
          'Content-Type': 'text/html; charset=UTF-8',
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, OPTIONS',
          'Cache-Control': 'public, max-age=3600',
        },
      });
    }

    // Binary PDF document
    return new Response(arrayBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${fileName}"`,
        'Content-Length': String(arrayBuffer.byteLength),
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Cache-Control': 'public, max-age=86400',
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: 'Proxy download error: ' + err.message },
      { status: 500 }
    );
  }
}
