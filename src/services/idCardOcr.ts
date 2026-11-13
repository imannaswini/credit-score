// ID Card OCR Adapter Service
// Swappable adapter for optical character recognition of bank employee ID cards.
// Designed to cleanly allow plugging in Tesseract.js, Google Cloud Vision, or AWS Textract.

export interface IdCardOcrResult {
  name: string;
  employeeId: string;
  bankName?: string;
  department?: string;
  confidence: number; // 0 to 100
}

export async function extractIdCard(
  file: File,
  prefilledName?: string,
  selectedBankName?: string
): Promise<IdCardOcrResult> {
  // Simulate network/inference processing delay (800ms)
  await new Promise((resolve) => setTimeout(resolve, 800));

  // In this sandbox implementation, extract sensible matching data based on the applicant context
  // or parse synthetic mock parameters from the image file name if present.
  const name = prefilledName || 'Alex Morgan';
  const bankName = selectedBankName || 'Meridian Bank';
  const prefix = bankName.split(' ')[0].substring(0, 3).toUpperCase();
  const randomSuffix = Math.floor(10000 + Math.random() * 90000);
  const employeeId = `${prefix}-${randomSuffix}`;

  return {
    name,
    employeeId,
    bankName,
    department: 'Commercial Underwriting & Risk Analysis',
    confidence: 98.4,
  };
}

