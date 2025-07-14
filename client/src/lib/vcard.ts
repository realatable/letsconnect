import type { Contact, UserProfile } from '@/types/contact';

export function generateVCard(contact: Contact | UserProfile): string {
  const isUserProfile = 'fullName' in contact;
  
  const name = isUserProfile ? contact.fullName || '' : contact.name || '';
  const company = contact.company || '';
  const title = contact.title || '';
  const email = contact.email || '';
  const phone = contact.phone || '';
  const website = contact.website || '';
  const notes = !isUserProfile && 'notes' in contact ? contact.notes || '' : '';

  return `BEGIN:VCARD
VERSION:3.0
FN:${name}
ORG:${company}
TITLE:${title}
EMAIL:${email}
TEL:${phone}
URL:${website}
${notes ? `NOTE:${notes}` : ''}
END:VCARD`.replace(/\n\n/g, '\n');
}

export function parseVCard(vCardText: string): Partial<Contact> {
  const lines = vCardText.split('\n');
  const contact: Partial<Contact> = {};

  for (const line of lines) {
    const [key, ...valueParts] = line.split(':');
    const value = valueParts.join(':').trim();

    switch (key) {
      case 'FN':
        contact.name = value;
        break;
      case 'ORG':
        contact.company = value;
        break;
      case 'TITLE':
        contact.title = value;
        break;
      case 'EMAIL':
        contact.email = value;
        break;
      case 'TEL':
        contact.phone = value;
        break;
      case 'URL':
        contact.website = value;
        break;
      case 'NOTE':
        contact.notes = value;
        break;
    }
  }

  return contact;
}

export function downloadVCard(contact: Contact | UserProfile, filename?: string): void {
  const vcard = generateVCard(contact);
  const blob = new Blob([vcard], { type: 'text/vcard' });
  const url = window.URL.createObjectURL(blob);
  
  const a = document.createElement('a');
  a.href = url;
  a.download = filename || `${getContactName(contact)}.vcf`;
  document.body.appendChild(a);
  a.click();
  
  window.URL.revokeObjectURL(url);
  document.body.removeChild(a);
}

function getContactName(contact: Contact | UserProfile): string {
  const name = 'fullName' in contact ? contact.fullName : contact.name;
  return name || 'contact';
}
