/** The shared Demo account (GLOSSARY): anyone can sign in to it, so its name stays as seeded. */
export const DEMO = { email: 'demo@nislope.app', password: 'nislope-demo' };

export const isDemoAccount = (email: string) => email.trim().toLowerCase() === DEMO.email;
