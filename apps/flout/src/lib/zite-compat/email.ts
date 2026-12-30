export const Email = {
  async send(_opts: {
    to: string;
    subject: string;
    html?: string;
    text?: string;
    lang?: string;
    fromName?: string;
  }) {
    // Email integration is unavailable in local mode.
    return { ok: true };
  },
};
