import fs from 'fs/promises';

export async function extractTextFromPdf(filePath: string): Promise<string> {
  const pdfParse = (await import('pdf-parse')).default;
  const dataBuffer = await fs.readFile(filePath);
  const data = await pdfParse(dataBuffer);
  return data.text;
}

export async function extractTextFromWord(filePath: string): Promise<string> {
  const mammoth = await import('mammoth');
  const buffer = await fs.readFile(filePath);
  const result = await mammoth.extractRawText({ buffer });
  return result.value;
}

export interface ParsedQuestion {
  question_text: string;
  option_a?: string;
  option_b?: string;
  option_c?: string;
  option_d?: string;
  correct_option?: 'A' | 'B' | 'C' | 'D';
}

export function parseQuestionsFromText(text: string): ParsedQuestion[] {
  const questions: ParsedQuestion[] = [];
  const blocks = text.split(/(?=Q\d+\.|Question\s*\d+\.|^\d+\.\s)/gim).filter((b) => b.trim().length > 10);
  for (const block of blocks) {
    const trimmed = block.replace(/^(Q\d+\.|Question\s*\d+\.|^\d+\.)\s*/gim, '').trim();
    if (!trimmed) continue;
    const optionMatch = trimmed.match(/\b([A-Da-d])[\.\)]\s*([^\n]+)(?=\s*[A-Da-d][\.\)]|$)/g);
    if (optionMatch && optionMatch.length >= 2) {
      const options: string[] = [];
      const letters = ['A', 'B', 'C', 'D'];
      for (let i = 0; i < Math.min(4, optionMatch.length); i++) {
        const m = optionMatch[i].match(/^[A-Da-d][\.\)]\s*(.+)$/s);
        options.push(m ? m[1].trim() : optionMatch[i].trim());
      }
      const questionPart = trimmed.split(/\b[A-Da-d][\.\)]/)[0].trim();
      questions.push({
        question_text: questionPart,
        option_a: options[0],
        option_b: options[1],
        option_c: options[2],
        option_d: options[3],
      });
    } else {
      questions.push({ question_text: trimmed });
    }
  }
  if (questions.length === 0 && text.trim().length > 20) {
    questions.push({ question_text: text.trim() });
  }
  return questions;
}
