import type { SettingValue } from '../settings/index.js';

interface Facts {
  reader: string;
  /** Null when the user was deleted. */
  writer: string | null;
  title: string;
  comment: string;
  requestUrl: string;
  preferencesUrl: string;
}

type Language = SettingValue<'ui.language'>;

const texts: Record<Language, (facts: Facts) => [string, ...string[]]> = {
  en: ({ reader, writer, title, comment, requestUrl, preferencesUrl }) => [
    `New comment on “${title}”`,
    `Hello ${reader},`,
    `${writer ?? 'Deleted user'} commented on your request “${title}”:`,
    comment,
    `Open the request:\n${requestUrl}`,
    `You get this email because “Comments on my requests” is on in your preferences:\n${preferencesUrl}`,
  ],
  ar: ({ reader, writer, title, comment, requestUrl, preferencesUrl }) => [
    `تعليق جديد على طلبك «${title}»`,
    `مرحبًا ${reader}،`,
    `تعليق جديد من ${writer ?? 'مستخدم محذوف'} على طلبك «${title}»:`,
    comment,
    `لفتح الطلب:\n${requestUrl}`,
    `تصلك هذه الرسالة لأن خيار «التعليقات على طلباتي» مفعّل في تفضيلاتك:\n${preferencesUrl}`,
  ],
};

/** The subject and the text. What a user wrote is marked, so it cannot look like our own words. */
export function commentMail(
  language: Language,
  facts: Facts,
): { subject: string; text: string } {
  const [subject, ...parts] = texts[language]({
    ...facts,
    reader: oneLine(facts.reader),
    writer: facts.writer && oneLine(facts.writer),
    title: oneLine(facts.title),
    comment: facts.comment.replace(/^/gm, '> '),
  });
  return { subject, text: `${parts.join('\n\n')}\n` };
}

const oneLine = (text: string) => text.replace(/\s+/g, ' ');
