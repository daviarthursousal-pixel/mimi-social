import React from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";

export function InfoPage({
  title,
  subtitle,
  icon,
  sections,
}: {
  title: React.ReactNode;
  subtitle: string;
  icon: React.ReactNode;
  sections: Array<{ heading: string; body: string }>;
}) {
  return (
    <AppShell>
      <div className="card-slot">
        <div className="welcome spatial-card">
          <div className="welcome-copy">
            <h1>{title}</h1>
            <p>{subtitle}</p>
          </div>
          <div className="welcome-iso" aria-hidden="true">
            <div className="iso-layer l1" />
            <div className="iso-layer l2" />
            <div className="iso-layer l3">{icon}</div>
          </div>
        </div>
      </div>

      <div className="card-slot">
        <article className="card spatial-card" style={{ padding: 24 }}>
          {sections.map((sec) => (
            <section key={sec.heading} style={{ marginBottom: 18 }}>
              <h2 style={{ fontSize: 16, margin: "0 0 6px" }}>{sec.heading}</h2>
              <p
                style={{
                  margin: 0,
                  color: "#786a75",
                  lineHeight: 1.7,
                  fontSize: 14,
                }}
              >
                {sec.body}
              </p>
            </section>
          ))}
          <div style={{ marginTop: 18 }}>
            <Link href="/" className="soft-btn" style={{ display: "inline-block" }}>
              ← Voltar ao início
            </Link>
          </div>
        </article>
      </div>
    </AppShell>
  );
}
