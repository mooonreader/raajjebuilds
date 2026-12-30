/** Browsers built into other apps, where Google sign-in is refused. */
export const isInApp = (ua: string) =>
  /FBAN|FBAV|FB_IAB|Instagram|TikTok|musical_ly|BytedanceWebview|trill_|Viber|Snapchat|LinkedInApp|Twitter(?! Card)|Line\/|; wv\)/i.test(ua);
export const isAndroid = (ua: string) => /Android/i.test(ua);
/** Asks Android to open a page in the person's normal browser. */
export const androidIntent = (href: string) => {
  const u = new URL(href);
  return `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=${u.protocol.replace(':', '')};action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;end`;
};
