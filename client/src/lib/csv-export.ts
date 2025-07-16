import type { Contact } from "@/types/contact";

export function generateCSV(contacts: Contact[]): string {
  // Define CSV headers
  const headers = [
    'Name',
    'Title',
    'Company',
    'Email',
    'Phone',
    'Website',
    'Address',
    'Notes',
    'Scan Date',
    'Verified',
    'OCR Confidence'
  ];

  // Helper function to escape CSV values
  const escapeCSV = (value: string | null | undefined): string => {
    if (!value) return '';
    // Escape quotes and wrap in quotes if contains comma, quote, or newline
    const stringValue = String(value);
    if (stringValue.includes(',') || stringValue.includes('"') || stringValue.includes('\n')) {
      return `"${stringValue.replace(/"/g, '""')}"`;
    }
    return stringValue;
  };

  // Generate CSV rows
  const rows = contacts.map(contact => [
    escapeCSV(contact.name),
    escapeCSV(contact.title),
    escapeCSV(contact.company),
    escapeCSV(contact.email),
    escapeCSV(contact.phone),
    escapeCSV(contact.website),
    escapeCSV(contact.address),
    escapeCSV(contact.notes),
    contact.scanDate ? new Date(contact.scanDate).toLocaleDateString() : '',
    contact.isVerified ? 'Yes' : 'No',
    contact.ocrConfidence ? `${contact.ocrConfidence}%` : ''
  ]);

  // Combine headers and rows
  const csvContent = [headers.join(','), ...rows.map(row => row.join(','))].join('\n');
  
  return csvContent;
}

export function downloadCSV(contacts: Contact[], filename?: string): void {
  const csvContent = generateCSV(contacts);
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' });
  const url = window.URL.createObjectURL(blob);
  
  const a = document.createElement('a');
  a.href = url;
  a.download = filename || `contacts_export_${new Date().toISOString().split('T')[0]}.csv`;
  a.style.display = 'none';
  
  document.body.appendChild(a);
  a.click();
  
  // Clean up
  setTimeout(() => {
    window.URL.revokeObjectURL(url);
    document.body.removeChild(a);
  }, 100);
}

export function downloadAllContactsCSV(contacts: Contact[]): void {
  const timestamp = new Date().toISOString().split('T')[0];
  const filename = `all_contacts_${timestamp}.csv`;
  downloadCSV(contacts, filename);
}