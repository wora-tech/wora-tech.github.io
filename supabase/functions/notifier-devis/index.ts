// WORA Tech : envoie un e-mail à chaque nouvelle demande de devis.
// Appelée uniquement par la base (déclencheur apres_ajout_demande), avec un secret partagé.
// Secrets attendus : RESEND_API_KEY, NOTIF_EMAIL (copie facultative ; contact@wora-tech.com reçoit toujours). Le secret partagé est dans le coffre (Vault) de la base.
import { createClient } from "npm:@supabase/supabase-js@2";

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Méthode non autorisée", { status: 405 });
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: autorise } = await db.rpc("verifier_secret_notification", { s: req.headers.get("x-wora-secret") ?? "" });
  if (autorise !== true) return new Response("Non autorisé", { status: 401 });

  const { id } = await req.json().catch(() => ({}));
  if (typeof id !== "string") return new Response("id manquant", { status: 400 });

  const { data: d, error } = await db.from("demandes_devis").select("*").eq("id", id).single();
  if (error || !d) return new Response("Demande introuvable", { status: 404 });
  if (d.notifie_le) return new Response("Déjà notifiée", { status: 200 });

  const mailRe = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const replyTo = d.email ?? (d.contact && mailRe.test(d.contact) ? d.contact : null);
  const tel = d.telephone ?? (d.contact && !mailRe.test(d.contact) ? d.contact : null);
  const chiffres = tel ? tel.replace(/\D/g, "").replace(/^00/, "") : "";
  const waNum = chiffres.length === 9 ? "242" + chiffres : chiffres; // 06 xxx xx xx -> 24206xxxxxxx
  const ligne = (label: string, v: string | null, href?: string) =>
    v ? `<p><b>${label} :</b> ${href ? `<a href="${esc(href)}">${esc(v)}</a>` : esc(v)}</p>` : "";
  const quand = new Date(d.cree_le).toLocaleString("fr-FR", { timeZone: "Africa/Brazzaville" });
  const html = `
  <div style="font-family:Arial,sans-serif;max-width:560px;color:#0b1530">
    <div style="background:linear-gradient(135deg,#001491,#0436B1 60%,#52C2F0);color:#fff;padding:18px 22px;border-radius:12px 12px 0 0">
      <b style="font-size:18px">Nouvelle demande de devis</b><br><span style="opacity:.85">${esc(quand)}</span>
    </div>
    <div style="border:1px solid #dfe5f0;border-top:0;padding:18px 22px;border-radius:0 0 12px 12px">
      <p><b>Nom :</b> ${esc(d.nom)}</p>
      ${ligne("Téléphone", tel, tel ? `tel:${tel.replace(/[^\d+]/g, "")}` : undefined)}
      ${tel && waNum.length >= 8 ? `<p><a href="https://wa.me/${waNum}">Répondre sur WhatsApp</a></p>` : ""}
      ${ligne("E-mail", replyTo, replyTo ? `mailto:${replyTo}` : undefined)}
      <p><b>Type de projet :</b> ${esc(d.type_projet)}</p>
      <p><b>Besoin :</b><br>${esc(d.besoin).replace(/\n/g, "<br>")}</p>
    </div>
  </div>`;

  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${Deno.env.get("RESEND_API_KEY")}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: "WORA Tech <devis@wora-tech.com>",
      to: [...new Set(["contact@wora-tech.com", Deno.env.get("NOTIF_EMAIL")].filter(Boolean))],
      subject: `Demande de devis : ${d.type_projet} (${d.nom})`,
      html,
      ...(replyTo ? { reply_to: replyTo } : {}),
    }),
  });
  if (!r.ok) return new Response(`Resend : ${await r.text()}`, { status: 502 });

  await db.from("demandes_devis").update({ notifie_le: new Date().toISOString() }).eq("id", id);
  return new Response("OK", { status: 200 });
});
