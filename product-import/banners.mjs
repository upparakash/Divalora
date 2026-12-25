const S = "file:///C:/Users/ADMIN/OneDrive/Desktop/Divelora/server/src";
const { Banner } = await import(`${S}/models/index.js`);
for (const b of await Banner.findAll()) console.log(JSON.stringify({ id: b.id, placement: b.placement, isActive: b.isActive, eyebrow: b.eyebrow, title: b.title, subtitle: b.subtitle, cta: b.ctaLabel, media: b.mediaPath || b.media || b.filename }));
process.exit(0);
