export type BotConfig = {
  sheltifyUrl: string,
  sheltifyUser: string,
  sheltifyPassword: string,
  /** Address of the sheltify admin without trailing slash, for links in the group. */
  adminUrl: string,
  /** Group ids (…@g.us) or exact group names whose images are uploaded. */
  groups: string[],
  tags: string[],
  /** How long nothing may arrive from a sender until the bot asks about images without clear name. */
  quietMs: number,
  /** How long images wait for a name. */
  maxWaitMs: number,
  /** Reacts to images with ✅ when uploaded, ❓ while no clear name is known and ⚠️ on errors. */
  reactions: boolean,
  /** Answers in the group when a name is unknown or images got no name. */
  replies: boolean,
  dataDir: string,
};

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Umgebungsvariable ${name} fehlt (siehe .env.example)`);
  }
  return value;
}

function list(value: string | undefined): string[] {
  return (value ?? '').split(',').map(v => v.trim()).filter(Boolean);
}

function seconds(name: string, fallback: number): number {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`${name} muss eine positive Zahl (Sekunden) sein`);
  }
  return value * 1000;
}

function flag(name: string, fallback: boolean): boolean {
  const value = process.env[name]?.trim().toLowerCase();
  return value ? ['1', 'true', 'yes', 'ja'].includes(value) : fallback;
}

export function loadConfig(requireGroups: boolean): BotConfig {
  const groups = list(process.env.WHATSAPP_GROUPS);
  if (requireGroups && groups.length === 0) {
    throw new Error('WHATSAPP_GROUPS fehlt. "npm run list-groups" zeigt die Gruppen des verbundenen Kontos.');
  }
  return {
    sheltifyUrl: required('SHELTIFY_URL'),
    sheltifyUser: required('SHELTIFY_USER'),
    sheltifyPassword: required('SHELTIFY_PASSWORD'),
    adminUrl: (process.env.SHELTIFY_ADMIN_URL?.trim() || 'https://editor.sheltify.de').replace(/\/+$/, ''),
    groups,
    tags: list(process.env.SHELTIFY_TAGS ?? 'WhatsApp'),
    quietMs: seconds('NAME_AFTER_IMAGES_SECONDS', 60),
    maxWaitMs: seconds('NAME_VALID_SECONDS', 10 * 60),
    reactions: flag('REACTIONS', true),
    replies: flag('REPLIES', true),
    dataDir: process.env.DATA_DIR?.trim() || 'data',
  };
}
