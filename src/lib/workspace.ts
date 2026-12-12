export interface GmailSummary {
  id: string;
  subject: string;
  from: string;
  date: string;
  snippet: string;
}

export interface GoogleDocSummary {
  id: string;
  name: string;
  modifiedTime: string;
  excerpt: string;
}

function extractDocText(docJson: {
  body?: {
    content?: Array<{
      paragraph?: {
        elements?: Array<{ textRun?: { content?: string } }>;
      };
    }>;
  };
}): string {
  const chunks: string[] = [];
  for (const block of docJson.body?.content || []) {
    for (const el of block.paragraph?.elements || []) {
      if (el.textRun?.content) {
        chunks.push(el.textRun.content);
      }
    }
  }
  return chunks.join('').replace(/\s+/g, ' ').trim().slice(0, 1200);
}

export async function fetchRecentGmailSummaries(accessToken: string): Promise<GmailSummary[]> {
  const listRes = await fetch(
    'https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=5',
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!listRes.ok) {
    throw new Error('Could not read Gmail messages. Please re-authorize Google Workspace access.');
  }
  const listData = (await listRes.json()) as { messages?: Array<{ id: string }> };
  const ids = (listData.messages || []).slice(0, 5);

  const details = await Promise.all(
    ids.map(async (item) => {
      const msgRes = await fetch(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(
          item.id
        )}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`,
        {
          headers: { Authorization: `Bearer ${accessToken}` },
        }
      );
      if (!msgRes.ok) return null;
      const msgData = (await msgRes.json()) as {
        id: string;
        snippet?: string;
        payload?: { headers?: Array<{ name: string; value: string }> };
      };
      const headers = msgData.payload?.headers || [];
      const getHeader = (name: string) =>
        headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value || '';
      return {
        id: msgData.id,
        subject: getHeader('Subject') || '(No Subject)',
        from: getHeader('From') || 'Unknown Sender',
        date: getHeader('Date') || '',
        snippet: msgData.snippet || '',
      } as GmailSummary;
    })
  );

  return details.filter((d): d is GmailSummary => Boolean(d));
}

export async function fetchRecentGoogleDocs(accessToken: string): Promise<GoogleDocSummary[]> {
  const driveRes = await fetch(
    "https://www.googleapis.com/drive/v3/files?q=mimeType%3D'application%2Fvnd.google-apps.document'%20and%20trashed%3Dfalse&pageSize=4&orderBy=modifiedTime%20desc&fields=files(id,name,modifiedTime)",
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!driveRes.ok) {
    throw new Error('Could not list Google Docs. Please re-authorize Google Workspace access.');
  }
  const driveData = (await driveRes.json()) as {
    files?: Array<{ id: string; name: string; modifiedTime?: string }>;
  };
  const files = (driveData.files || []).slice(0, 4);

  const docs = await Promise.all(
    files.map(async (file) => {
      try {
        const docRes = await fetch(
          `https://docs.googleapis.com/v1/documents/${encodeURIComponent(file.id)}`,
          {
            headers: { Authorization: `Bearer ${accessToken}` },
          }
        );
        if (!docRes.ok) {
          return {
            id: file.id,
            name: file.name,
            modifiedTime: file.modifiedTime || '',
            excerpt: '',
          };
        }
        const docJson = await docRes.json();
        return {
          id: file.id,
          name: file.name,
          modifiedTime: file.modifiedTime || '',
          excerpt: extractDocText(docJson),
        };
      } catch {
        return {
          id: file.id,
          name: file.name,
          modifiedTime: file.modifiedTime || '',
          excerpt: '',
        };
      }
    })
  );

  return docs;
}

export async function buildWorkspaceContext(accessToken: string): Promise<string> {
  const sections: string[] = [];

  try {
    const emails = await fetchRecentGmailSummaries(accessToken);
    if (emails.length > 0) {
      sections.push(
        'RECENT GMAIL MESSAGES:\n' +
          emails
            .map(
              (e, i) =>
                `${i + 1}. Subject: "${e.subject}" | From: ${e.from} | Snippet: ${e.snippet}`
            )
            .join('\n')
      );
    } else {
      sections.push('RECENT GMAIL MESSAGES: Inbox is empty.');
    }
  } catch (err) {
    sections.push(
      `GMAIL STATUS: ${err instanceof Error ? err.message : 'Unable to read Gmail.'}`
    );
  }

  try {
    const docs = await fetchRecentGoogleDocs(accessToken);
    if (docs.length > 0) {
      sections.push(
        'RECENT GOOGLE DOCS:\n' +
          docs
            .map(
              (d, i) =>
                `${i + 1}. Title: "${d.name}" | Excerpt: ${d.excerpt || '(Empty document)'}`
            )
            .join('\n')
      );
    } else {
      sections.push('RECENT GOOGLE DOCS: No Google Docs found.');
    }
  } catch (err) {
    sections.push(
      `GOOGLE DOCS STATUS: ${err instanceof Error ? err.message : 'Unable to read Google Docs.'}`
    );
  }

  return sections.join('\n\n');
}

export function isWorkspaceQuery(text: string): boolean {
  const lower = text.toLowerCase();
  return /gmail|email|inbox|mail|google doc|docs|document|drive|إيميل|بريد|رسائل|جيميل|مستند|ملفاتي|دوكس|جوجل درايف|correo|documento/.test(
    lower
  );
}
