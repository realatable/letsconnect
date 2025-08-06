import type { Contact, UserProfile } from '@/types/contact';

export function generateVCard(contact: Contact | UserProfile): string {
  const isUserProfile = 'fullName' in contact;
  
  const name = isUserProfile ? contact.fullName || '' : (contact as Contact).name || '';
  const company = contact.company || '';
  const title = contact.title || '';
  const email = contact.email || '';
  const phone = contact.phone || '';
  const website = contact.website || '';
  const address = !isUserProfile && 'address' in contact ? contact.address || '' : '';
  const notes = !isUserProfile && 'notes' in contact ? contact.notes || '' : '';

  // Create a proper vCard 3.0 format
  let vcard = 'BEGIN:VCARD\n';
  vcard += 'VERSION:3.0\n';
  
  // Full name is required
  if (name) {
    vcard += `FN:${name}\n`;
    // Add structured name (N:Last;First;Middle;Prefix;Suffix)
    const nameParts = name.split(' ');
    if (nameParts.length >= 2) {
      vcard += `N:${nameParts[nameParts.length - 1]};${nameParts.slice(0, -1).join(' ')};;;\n`;
    } else {
      vcard += `N:${name};;;;\n`;
    }
  }
  
  // Organization
  if (company) vcard += `ORG:${company}\n`;
  
  // Title
  if (title) vcard += `TITLE:${title}\n`;
  
  // Email
  if (email) vcard += `EMAIL;TYPE=INTERNET:${email}\n`;
  
  // Phone
  if (phone) vcard += `TEL;TYPE=CELL:${phone}\n`;
  
  // Website
  if (website) {
    const url = website.startsWith('http') ? website : `https://${website}`;
    vcard += `URL:${url}\n`;
  }
  
  // Address
  if (address) {
    const cleanAddress = address.replace(/\n/g, ', ');
    vcard += `ADR;TYPE=WORK:;;${cleanAddress};;;;\n`;
  }
  
  // Notes
  if (notes) vcard += `NOTE:${notes}\n`;
  
  vcard += 'END:VCARD';
  
  return vcard;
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

export function downloadAllContactsVCard(contacts: Contact[]): void {
  if (contacts.length === 0) {
    console.warn('No contacts to export');
    return;
  }

  // Generate combined vCard data for all contacts
  const allVCardData = contacts.map(contact => generateVCard(contact)).join('\n\n');
  
  const blob = new Blob([allVCardData], { type: 'text/vcard' });
  const url = window.URL.createObjectURL(blob);
  
  const a = document.createElement('a');
  a.href = url;
  a.download = `all-contacts-${new Date().toISOString().split('T')[0]}.vcf`;
  document.body.appendChild(a);
  a.click();
  
  window.URL.revokeObjectURL(url);
  document.body.removeChild(a);
}

function getContactName(contact: Contact | UserProfile): string {
  const name = 'fullName' in contact ? contact.fullName : (contact as Contact).name;
  return name || 'contact';
}
