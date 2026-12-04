import {
  WorkspaceCalendarEvent,
  WorkspaceDriveFile,
  WorkspaceEmailDetail,
  WorkspaceEmailSummary,
} from '../types';

export class WorkspaceAuthError extends Error {
  constructor(message = 'Sessão Google Workspace expirada. Autoriza novamente.') {
    super(message);
    this.name = 'WorkspaceAuthError';
  }
}

async function googleFetch(url: string, token: string, init?: RequestInit) {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init?.headers || {}),
    },
  });
  if (res.status === 401 || res.status === 403) {
    throw new WorkspaceAuthError('Autorização Google Workspace expirada ou insuficiente.');
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Erro Google API (${res.status}): ${errText.slice(0, 160)}`);
  }
  if (res.status === 204) return null;
  return res.json();
}

export async function fetchCalendarEvents(
  token: string,
  maxResults = 15
): Promise<WorkspaceCalendarEvent[]> {
  const timeMin = new Date().toISOString();
  const params = new URLSearchParams({
    timeMin,
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: String(maxResults),
  });
  const data = await googleFetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`,
    token
  );
  const items = Array.isArray(data?.items) ? data.items : [];
  return items.map((ev: any) => ({
    id: String(ev.id || ''),
    summary: String(ev.summary || '(Sem título)'),
    start: String(ev.start?.dateTime || ev.start?.date || ''),
    end: String(ev.end?.dateTime || ev.end?.date || ''),
    allDay: Boolean(ev.start?.date && !ev.start?.dateTime),
    location: typeof ev.location === 'string' ? ev.location : undefined,
    description: typeof ev.description === 'string' ? ev.description : undefined,
    htmlLink: typeof ev.htmlLink === 'string' ? ev.htmlLink : undefined,
    hangoutLink: typeof ev.hangoutLink === 'string' ? ev.hangoutLink : undefined,
  }));
}

export async function createCalendarEvent(
  token: string,
  input: {
    summary: string;
    startIso: string;
    endIso?: string;
    description?: string;
    location?: string;
    timeZone?: string;
  }
): Promise<WorkspaceCalendarEvent> {
  const startDate = new Date(input.startIso);
  const endDate = input.endIso
    ? new Date(input.endIso)
    : new Date(startDate.getTime() + 60 * 60 * 1000);

  const tz = input.timeZone || 'Africa/Maputo';
  const created = await googleFetch(
    'https://www.googleapis.com/calendar/v3/calendars/primary/events',
    token,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        summary: input.summary,
        ...(input.description ? { description: input.description } : {}),
        ...(input.location ? { location: input.location } : {}),
        start: { dateTime: startDate.toISOString(), timeZone: tz },
        end: { dateTime: endDate.toISOString(), timeZone: tz },
      }),
    }
  );

  return {
    id: String(created.id || ''),
    summary: String(created.summary || input.summary),
    start: String(created.start?.dateTime || created.start?.date || startDate.toISOString()),
    end: String(created.end?.dateTime || created.end?.date || endDate.toISOString()),
    location: created.location,
    description: created.description,
    htmlLink: created.htmlLink,
  };
}

export async function deleteCalendarEvent(token: string, eventId: string): Promise<void> {
  await googleFetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}`,
    token,
    { method: 'DELETE' }
  );
}

function getHeaderValue(headers: any[], name: string): string {
  const target = name.toLowerCase();
  const hit = Array.isArray(headers)
    ? headers.find((h) => String(h?.name || '').toLowerCase() === target)
    : null;
  return String(hit?.value || '');
}

function decodeBase64UrlUtf8(raw: string): string {
  try {
    const normalized = raw.replace(/-/g, '+').replace(/_/g, '/');
    const binary = atob(normalized);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder('utf-8').decode(bytes);
  } catch {
    return '';
  }
}

function encodeUtf8Base64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function extractEmailBody(payload: any): string {
  if (!payload) return '';
  if (payload.body?.data && payload.mimeType === 'text/plain') {
    return decodeBase64UrlUtf8(payload.body.data);
  }
  if (Array.isArray(payload.parts)) {
    for (const part of payload.parts) {
      if (part.mimeType === 'text/plain' && part.body?.data) {
        return decodeBase64UrlUtf8(part.body.data);
      }
    }
    for (const part of payload.parts) {
      const nested = extractEmailBody(part);
      if (nested) return nested;
    }
  }
  if (payload.body?.data) {
    const raw = decodeBase64UrlUtf8(payload.body.data);
    return raw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }
  return '';
}

export async function fetchGmailMessages(
  token: string,
  query = '',
  maxResults = 12
): Promise<WorkspaceEmailSummary[]> {
  const params = new URLSearchParams({
    maxResults: String(maxResults),
    ...(query.trim() ? { q: query.trim() } : {}),
  });
  const list = await googleFetch(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?${params.toString()}`,
    token
  );
  const refs: Array<{ id: string }> = Array.isArray(list?.messages) ? list.messages : [];
  if (refs.length === 0) return [];

  const details = await Promise.all(
    refs.slice(0, maxResults).map((r) =>
      googleFetch(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(
          r.id
        )}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`,
        token
      ).catch(() => null)
    )
  );

  return details
    .filter(Boolean)
    .map((msg: any) => {
      const hdrs = msg?.payload?.headers || [];
      return {
        id: String(msg.id || ''),
        threadId: msg.threadId ? String(msg.threadId) : undefined,
        subject: getHeaderValue(hdrs, 'Subject') || '(Sem assunto)',
        from: getHeaderValue(hdrs, 'From') || 'Desconhecido',
        date: getHeaderValue(hdrs, 'Date') || '',
        snippet: String(msg.snippet || ''),
        unread: Array.isArray(msg.labelIds) && msg.labelIds.includes('UNREAD'),
      };
    });
}

export async function fetchGmailMessageDetail(
  token: string,
  messageId: string
): Promise<WorkspaceEmailDetail> {
  const msg = await googleFetch(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(messageId)}?format=full`,
    token
  );
  const hdrs = msg?.payload?.headers || [];
  const bodyText = extractEmailBody(msg?.payload) || String(msg?.snippet || '');
  return {
    id: String(msg.id || messageId),
    threadId: msg.threadId ? String(msg.threadId) : undefined,
    subject: getHeaderValue(hdrs, 'Subject') || '(Sem assunto)',
    from: getHeaderValue(hdrs, 'From') || 'Desconhecido',
    to: getHeaderValue(hdrs, 'To') || '',
    date: getHeaderValue(hdrs, 'Date') || '',
    snippet: String(msg.snippet || ''),
    unread: Array.isArray(msg.labelIds) && msg.labelIds.includes('UNREAD'),
    bodyText: bodyText.slice(0, 12000),
  };
}

export async function sendGmailMessage(
  token: string,
  input: { to: string; subject: string; body: string }
): Promise<{ id: string }> {
  const cleanTo = input.to.replace(/[\r\n]/g, '').trim();
  const cleanSubj = input.subject.replace(/[\r\n]/g, '').trim();
  const rawMessage = [
    `To: ${cleanTo}`,
    `Subject: =?UTF-8?B?${btoa(unescape(encodeURIComponent(cleanSubj)))}?=`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: 8bit',
    '',
    input.body,
  ].join('\r\n');

  const encoded = encodeUtf8Base64Url(rawMessage);
  const res = await googleFetch(
    'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
    token,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ raw: encoded }),
    }
  );
  return { id: String(res?.id || '') };
}

export async function fetchDriveFiles(
  token: string,
  query = '',
  pageSize = 15
): Promise<WorkspaceDriveFile[]> {
  const safeQ = query.trim().replace(/'/g, "\\'");
  const qClause = safeQ
    ? `trashed = false and name contains '${safeQ}'`
    : 'trashed = false';
  const params = new URLSearchParams({
    q: qClause,
    pageSize: String(pageSize),
    orderBy: 'modifiedTime desc',
    fields: 'files(id,name,mimeType,modifiedTime,webViewLink,size)',
  });
  const data = await googleFetch(
    `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
    token
  );
  const files = Array.isArray(data?.files) ? data.files : [];
  return files.map((f: any) => ({
    id: String(f.id || ''),
    name: String(f.name || 'Sem nome'),
    mimeType: String(f.mimeType || 'application/octet-stream'),
    modifiedTime: f.modifiedTime ? String(f.modifiedTime) : undefined,
    webViewLink: f.webViewLink ? String(f.webViewLink) : undefined,
    size: f.size ? String(f.size) : undefined,
  }));
}
