/**
 * PDF de la bitácora mensual, según los "Lineamientos de documentación" de LEAD at ULima:
 *  - A4, márgenes de 2.5 cm, interlineado 1.15, 6 pt después de cada párrafo, texto justificado y negro.
 *  - Título principal 20 pt centrado · sección 16 pt · subsección 13 pt · texto 11 pt · notas y tablas 10 pt.
 *  - Tablas simples con encabezado en negrita. Encabezado y pie institucionales en todas las páginas.
 *
 * Fuente: Helvetica (incluida en todo lector de PDF), con las mismas medidas que Arial.
 */
import { Document, Font, Image, Page, Polygon, StyleSheet, Svg, Text, View } from "@react-pdf/renderer";
import type { ReactNode } from "react";
import { dayKey, formatTime } from "@/lib/dates";
import { AGENDA_ESTADO, AGENDA_TIPO, AREA_STATUS, NOVEDAD_TIPO, REQUEST_STATUS, REQUEST_TYPE, TASK_PRIORITY } from "@/lib/labels";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import type { AreaStatus, UserRole } from "@/types";
import type { Kpis, MonthlyReport } from "./monthly";

// Sin cortar palabras con guiones (el corte por defecto es para inglés)
Font.registerHyphenationCallback((word) => [word]);

const NAVY = "#0B0B3B";
const PINK = "#D62F8D";
const PAGE_W = 595.28;
const CM = 28.35;
const MARGIN = 2.5 * CM;
const HEADER_H = 58;
const FOOTER_H = 46;

const s = StyleSheet.create({
  page: {
    fontFamily: "Helvetica",
    fontSize: 11,
    lineHeight: 1.15,
    color: "#000",
    paddingTop: HEADER_H + 26,
    paddingBottom: FOOTER_H + 24,
    paddingHorizontal: MARGIN,
  },
  bold: { fontFamily: "Helvetica-Bold" },
  title: { fontFamily: "Helvetica-Bold", fontSize: 20, textAlign: "center", marginBottom: 10 },
  subtitle: { fontFamily: "Helvetica-Bold", fontSize: 14, textAlign: "center", marginBottom: 6 },
  meta: { fontSize: 10, textAlign: "center", marginBottom: 6 },
  section: { fontFamily: "Helvetica-Bold", fontSize: 16, marginTop: 13, marginBottom: 6 },
  subsection: { fontFamily: "Helvetica-Bold", fontSize: 13, marginTop: 6, marginBottom: 6 },
  p: { textAlign: "justify", marginBottom: 6 },
  note: { fontSize: 10, textAlign: "justify", marginBottom: 6 },
  bulletRow: { flexDirection: "row", marginBottom: 3, paddingLeft: 12 },
  bulletDot: { width: 12 },
  bulletText: { flex: 1, textAlign: "justify" },
  table: { marginBottom: 6, fontSize: 10 },
  tr: { flexDirection: "row" },
  td: { borderRightWidth: 0.75, borderBottomWidth: 0.75, borderColor: "#000", paddingVertical: 4, paddingHorizontal: 5 },
  th: { fontFamily: "Helvetica-Bold", borderTopWidth: 0.75 },
  first: { borderLeftWidth: 0.75 },
});

/* ───────────── Formatos ───────────── */

const ddmm = (key: string) => `${key.slice(8, 10)}/${key.slice(5, 7)}`;
const dateCell = (d: Date, allDay = true) => (allDay ? ddmm(dayKey(d)) : `${ddmm(dayKey(d))} ${formatTime(d)}`);
const pctText = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)} %` : "—");

function delta(cur: number | null, prev: number | null, unit = "") {
  if (cur === null || prev === null) return "—";
  const d = cur - prev;
  if (d === 0) return "Sin cambio";
  return `${d > 0 ? "+" : "−"}${Math.abs(d)}${unit}`;
}

const onTimePct = (k: Kpis) => (k.dueInMonth > 0 ? Math.round((k.dueOnTime / k.dueInMonth) * 100) : null);

/** Último estado registrado del área en el mes */
const lastStatus = (weeks: (AreaStatus | null)[]) => [...weeks].reverse().find((w) => w) ?? null;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const joinNames = (names: string[]) =>
  names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} y ${names[names.length - 1]}`;

/* ───────────── Piezas ───────────── */

function Header({ logo }: { logo: Buffer | null }) {
  return (
    <View fixed style={{ position: "absolute", top: 0, left: 0, right: 0, height: HEADER_H }}>
      <Svg width={PAGE_W} height={HEADER_H}>
        <Polygon points={`0,0 205,0 205,30 0,30`} fill={PINK} />
        <Polygon points={`178,0 ${PAGE_W},0 ${PAGE_W},${HEADER_H} 208,${HEADER_H}`} fill={NAVY} />
      </Svg>
      <View style={{ position: "absolute", top: 15, right: logo ? 88 : MARGIN, alignItems: "flex-end" }}>
        <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 12, color: "#fff" }}>LEAD AT ULIMA</Text>
        <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 12, color: "#fff" }}>DIRECTIVA GENERAL</Text>
      </View>
      {logo && (
        // eslint-disable-next-line jsx-a11y/alt-text
        <Image src={{ data: logo, format: "png" }} style={{ position: "absolute", top: 5, right: 28, height: 48, width: 48, objectFit: "contain" }} />
      )}
    </View>
  );
}

function Footer({ label }: { label: string }) {
  return (
    <View fixed style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: FOOTER_H }}>
      <Svg width={PAGE_W} height={FOOTER_H}>
        <Polygon points={`380,${FOOTER_H - 22} ${PAGE_W},${FOOTER_H - 22} ${PAGE_W},${FOOTER_H} 380,${FOOTER_H}`} fill={PINK} />
        <Polygon points={`0,0 372,0 402,${FOOTER_H} 0,${FOOTER_H}`} fill={NAVY} />
      </Svg>
      <Text
        style={{ position: "absolute", left: MARGIN, top: 17, fontSize: 10, color: "#fff" }}
        render={({ pageNumber, totalPages }) => `${label} · Página ${pageNumber} de ${totalPages}`}
      />
    </View>
  );
}

const Section = ({ n, children }: { n: number; children: ReactNode }) => (
  <Text style={s.section} minPresenceAhead={60}>
    {n}. {children}
  </Text>
);
const Sub = ({ n, children }: { n: string; children: ReactNode }) => (
  <Text style={s.subsection} minPresenceAhead={40}>
    {n} {children}
  </Text>
);
const P = ({ children }: { children: ReactNode }) => <Text style={s.p}>{children}</Text>;
const Note = ({ children }: { children: ReactNode }) => <Text style={s.note}>{children}</Text>;
const Empty = ({ children }: { children: ReactNode }) => <Text style={s.p}>{children}</Text>;

function Bullet({ children }: { children: ReactNode }) {
  return (
    <View style={s.bulletRow} wrap={false}>
      <Text style={s.bulletDot}>•</Text>
      <Text style={s.bulletText}>{children}</Text>
    </View>
  );
}

type Col = { label: string; flex: number; align?: "left" | "center" | "right" };

function Table({ cols, rows }: { cols: Col[]; rows: (string | number)[][] }) {
  return (
    <View style={s.table}>
      <View style={s.tr} wrap={false}>
        {cols.map((c, i) => (
          <Text key={i} style={[s.td, s.th, i === 0 ? s.first : {}, { flex: c.flex, textAlign: c.align === "left" ? "left" : "center" }]}>
            {c.label}
          </Text>
        ))}
      </View>
      {rows.map((r, ri) => (
        <View key={ri} style={s.tr} wrap={false}>
          {cols.map((c, i) => (
            <Text key={i} style={[s.td, i === 0 ? s.first : {}, { flex: c.flex, textAlign: c.align ?? "left" }]}>
              {String(r[i] ?? "")}
            </Text>
          ))}
        </View>
      ))}
    </View>
  );
}

/** Barras horizontales sencillas (un solo color) */
function Bars({ items }: { items: { label: string; value: number | null; hint: string }[] }) {
  return (
    <View style={{ marginBottom: 6, fontSize: 10 }}>
      {items.map((it, i) => (
        <View key={i} style={{ flexDirection: "row", alignItems: "center", marginBottom: 4 }} wrap={false}>
          <Text style={{ width: 120, paddingRight: 6 }}>{it.label}</Text>
          <View style={{ flex: 1, height: 9, backgroundColor: "#E6E6EC" }}>
            {it.value !== null && it.value > 0 && <View style={{ width: `${it.value}%`, height: 9, backgroundColor: NAVY }} />}
          </View>
          <Text style={{ width: 100, textAlign: "right" }}>{it.hint}</Text>
        </View>
      ))}
    </View>
  );
}

/* ───────────── Documento ───────────── */

const LIMIT = 40;
const more = (total: number) =>
  total > LIMIT ? <Note>Se muestran los primeros {LIMIT} de {total} registros.</Note> : null;

export function MonthlyReportPdf({ r, logo }: { r: MonthlyReport; logo: Buffer | null }) {
  const { period: p, kpis: k, prevKpis: pk } = r;
  const prevMonth = r.previous.label.split(" de ")[0];
  const generated = dayKey(r.generatedAt);
  const footerLabel = `Bitácora mensual de la directiva · ${p.title}`;

  // Resumen automático
  const diffDone = k.tasksCompleted - pk.tasksCompleted;
  const cmp =
    pk.tasksCompleted === 0 && k.tasksCompleted === 0
      ? ""
      : diffDone === 0
        ? `, la misma cantidad que en ${prevMonth}`
        : ` (${Math.abs(diffDone)} ${diffDone > 0 ? "más" : "menos"} que en ${prevMonth})`;
  const atRisk = r.areas.filter((a) => lastStatus(a.weeks) === "en_riesgo").map((a) => a.name);
  const withIssues = r.areas.filter((a) => lastStatus(a.weeks) === "con_dificultades").map((a) => a.name);
  const openIssues = r.issues.filter((i) => !i.resolved).length;

  const summary = [
    `En ${p.label} ${k.tasksCompleted === 1 ? "se completó" : "se completaron"} ${plural(k.tasksCompleted, "tarea", "tareas")}${cmp}.`,
    k.dueInMonth > 0
      ? `De ${plural(k.dueInMonth, "entrega programada", "entregas programadas")} para el mes, ${k.dueOnTime} ${k.dueOnTime === 1 ? "se cumplió" : "se cumplieron"} a tiempo (${onTimePct(k)} %).`
      : "No hubo entregas programadas con fecha dentro del mes.",
    `${k.events === 1 ? "Se realizó" : "Se realizaron"} ${plural(k.events, "evento", "eventos")}${
      k.attendance !== null ? `, con una asistencia promedio de ${k.attendance} %` : ""
    }.`,
    k.overdueAtEnd > 0
      ? `Al cierre del mes quedaban ${k.overdueAtEnd} ${k.overdueAtEnd === 1 ? "tarea vencida" : "tareas vencidas"}.`
      : "Al cierre del mes no quedaban tareas vencidas.",
    atRisk.length ? `${atRisk.length === 1 ? "El área" : "Las áreas"} ${joinNames(atRisk)} ${atRisk.length === 1 ? "cerró" : "cerraron"} el mes en riesgo.` : "",
    withIssues.length ? `Con dificultades: ${joinNames(withIssues)}.` : "",
    openIssues ? `Quedan ${openIssues} ${openIssues === 1 ? "tema abierto" : "temas abiertos"} entre dificultades y pedidos de apoyo.` : "",
  ]
    .filter(Boolean)
    .join(" ");

  // Avances agrupados por área
  const byArea = new Map<string, { avances: typeof r.avances; tasks: typeof r.highlights }>();
  for (const a of r.areas) byArea.set(a.name, { avances: [], tasks: [] });
  const bucket = (name: string) => {
    if (!byArea.has(name)) byArea.set(name, { avances: [], tasks: [] });
    return byArea.get(name)!;
  };
  r.avances.forEach((a) => bucket(a.areaName).avances.push(a));
  r.highlights.forEach((h) => bucket(h.areaName ?? "Sin área").tasks.push(h));
  const areasWithNews = [...byArea.entries()].filter(([, v]) => v.avances.length || v.tasks.length);

  const toLabel = (req: MonthlyReport["requests"][number]) =>
    req.to ?? (req.toRole ? (ROLE_LABELS[req.toRole as UserRole] ?? req.toRole) : "—");

  return (
    <Document
      title={`Bitácora Mensual Directiva ${p.key}`}
      author="LEAD at ULima · Directiva General"
      subject={`Bitácora mensual de la directiva · ${p.title}`}
      language="es"
    >
      <Page size="A4" style={s.page}>
        <Header logo={logo} />
        <Footer label={footerLabel} />

        {/* Portada */}
        <Text style={s.title}>Bitácora mensual de la directiva</Text>
        <Text style={s.subtitle}>{p.title}</Text>
        <Text style={s.meta}>
          Periodo: del {ddmm(p.startKey)} al {ddmm(p.lastKey)} de {p.key.slice(0, 4)}
          {r.cycle ? ` · ${r.cycle.name}` : ""}
          {r.cycle && r.cycle.weeks.length
            ? ` (semanas ${r.cycle.weeks[0].n} a ${r.cycle.weeks[r.cycle.weeks.length - 1].n})`
            : ""}
          {` · Generado el ${ddmm(generated)}/${generated.slice(0, 4)}`}
        </Text>
        {r.partial && (
          <Note>
            <Text style={s.bold}>Reporte parcial:</Text> el mes aún no termina. Los datos corresponden al {ddmm(generated)}.
          </Note>
        )}

        {/* 1 */}
        <Section n={1}>Resumen del mes</Section>
        <P>{summary}</P>
        <Table
          cols={[
            { label: "Indicador", flex: 3.2, align: "left" },
            { label: p.title, flex: 1.3, align: "center" },
            { label: r.previous.title, flex: 1.3, align: "center" },
            { label: "Variación", flex: 1.1, align: "center" },
          ]}
          rows={[
            ["Tareas completadas", k.tasksCompleted, pk.tasksCompleted, delta(k.tasksCompleted, pk.tasksCompleted)],
            [
              "Entregas del mes cumplidas a tiempo",
              k.dueInMonth ? `${onTimePct(k)} % (${k.dueOnTime} de ${k.dueInMonth})` : "—",
              pk.dueInMonth ? `${onTimePct(pk)} %` : "—",
              delta(onTimePct(k), onTimePct(pk), " pp"),
            ],
            ["Tareas vencidas al cierre del mes", k.overdueAtEnd, pk.overdueAtEnd, delta(k.overdueAtEnd, pk.overdueAtEnd)],
            ["Tareas nuevas", k.tasksCreated, pk.tasksCreated, delta(k.tasksCreated, pk.tasksCreated)],
            ["Eventos realizados", k.events, pk.events, delta(k.events, pk.events)],
            [
              "Asistencia promedio a eventos",
              k.attendance === null ? "Sin registro" : `${k.attendance} %`,
              pk.attendance === null ? "Sin registro" : `${pk.attendance} %`,
              delta(k.attendance, pk.attendance, " pp"),
            ],
            ["Solicitudes recibidas", k.requestsCreated, pk.requestsCreated, delta(k.requestsCreated, pk.requestsCreated)],
            ["Solicitudes resueltas", k.requestsResolved, pk.requestsResolved, delta(k.requestsResolved, pk.requestsResolved)],
            ["Novedades en la bitácora", k.bitacora, pk.bitacora, delta(k.bitacora, pk.bitacora)],
            ["Comunicados publicados", k.announcements, pk.announcements, delta(k.announcements, pk.announcements)],
            ["Integrantes con actividad en la plataforma", k.activeUsers, pk.activeUsers, delta(k.activeUsers, pk.activeUsers)],
          ]}
        />
        <Note>
          “Entregas a tiempo”: tareas con fecha límite dentro del mes que se completaron hasta esa fecha. “pp”: puntos
          porcentuales.
          {r.avgResponseDays !== null
            ? ` Las solicitudes resueltas en el mes tardaron en promedio ${r.avgResponseDays.toFixed(1)} días en recibir respuesta.`
            : ""}
        </Note>

        {/* 2 */}
        <Section n={2}>Estado de las áreas</Section>
        <Sub n="2.1">Tareas y eventos por área</Sub>
        <Table
          cols={[
            { label: "Área", flex: 2.2, align: "left" },
            { label: "Tareas completadas", flex: 1.2, align: "center" },
            { label: "Entregas a tiempo", flex: 1.3, align: "center" },
            { label: "Vencidas al cierre", flex: 1.1, align: "center" },
            { label: "Eventos", flex: 0.9, align: "center" },
            { label: "Asistencia", flex: 1.1, align: "center" },
          ]}
          rows={r.areas.map((a) => [
            a.name,
            a.completed,
            a.dueInMonth ? `${a.dueOnTime} de ${a.dueInMonth}` : "—",
            a.overdueAtEnd,
            a.events,
            a.attendance === null ? "—" : `${a.attendance} %`,
          ])}
        />

        <Sub n="2.2">Cumplimiento de entregas del mes</Sub>
        {r.areas.some((a) => a.dueInMonth > 0) ? (
          <Bars
            items={r.areas.map((a) => ({
              label: a.name,
              value: a.dueInMonth ? Math.round((a.dueOnTime / a.dueInMonth) * 100) : null,
              hint: a.dueInMonth ? `${pctText(a.dueOnTime, a.dueInMonth)} (${a.dueOnTime} de ${a.dueInMonth})` : "Sin entregas",
            }))}
          />
        ) : (
          <Empty>Ninguna área tuvo tareas con fecha límite dentro del mes.</Empty>
        )}

        <Sub n="2.3">Estado semanal reportado en la bitácora</Sub>
        {r.cycle && r.cycle.weeks.length ? (
          <Table
            cols={[
              { label: "Área", flex: 2, align: "left" },
              ...r.cycle.weeks.map((w) => ({ label: `S${w.n} (${ddmm(w.startKey)})`, flex: 1.25, align: "center" as const })),
            ]}
            rows={r.areas.map((a) => [a.name, ...a.weeks.map((w) => (w ? AREA_STATUS[w].label : "—"))])}
          />
        ) : (
          <Empty>No hay un ciclo registrado que cubra este mes.</Empty>
        )}

        {/* 3 */}
        <Section n={3}>Avances y logros</Section>
        {areasWithNews.length === 0 ? (
          <Empty>No se registraron avances en la bitácora ni tareas prioritarias completadas este mes.</Empty>
        ) : (
          areasWithNews.map(([name, v], i) => (
            <View key={name}>
              <Sub n={`3.${i + 1}`}>{name}</Sub>
              {v.avances.map((a, j) => (
                <Bullet key={`a${j}`}>
                  <Text style={s.bold}>{ddmm(a.date)}</Text> · {a.text}
                </Bullet>
              ))}
              {v.tasks.map((t, j) => (
                <Bullet key={`t${j}`}>
                  <Text style={s.bold}>{ddmm(dayKey(new Date(t.date)))}</Text> · Tarea completada: {t.title} (prioridad{" "}
                  {TASK_PRIORITY[t.priority as keyof typeof TASK_PRIORITY]?.label.toLowerCase() ?? t.priority})
                </Bullet>
              ))}
            </View>
          ))
        )}

        {/* 4 */}
        <Section n={4}>Dificultades y pedidos de apoyo</Section>
        {r.issues.length === 0 ? (
          <Empty>No se registraron dificultades ni pedidos de apoyo.</Empty>
        ) : (
          <>
            <Table
              cols={[
                { label: "Fecha", flex: 0.8, align: "center" },
                { label: "Área", flex: 1.3, align: "left" },
                { label: "Tipo", flex: 1.2, align: "left" },
                { label: "Descripción", flex: 2.8, align: "left" },
                { label: "Próximo paso", flex: 2.2, align: "left" },
                { label: "Estado", flex: 1.1, align: "center" },
              ]}
              rows={r.issues.map((i) => [
                ddmm(i.date),
                i.areaName,
                NOVEDAD_TIPO[i.tipo].label,
                i.text,
                i.nextStep ?? "—",
                i.resolved ? "Resuelto" : i.carried ? "Abierto (mes anterior)" : "Pendiente",
              ])}
            />
            <Note>Incluye los temas de meses anteriores que seguían abiertos al cierre del mes.</Note>
          </>
        )}

        {/* 5 */}
        <Section n={5}>Agenda y acuerdos de la directiva</Section>
        <Sub n="5.1">Agenda de la directiva</Sub>
        {r.agenda.length === 0 ? (
          <Empty>No hay actividades registradas en la agenda de la directiva para este mes.</Empty>
        ) : (
          <Table
            cols={[
              { label: "Fecha", flex: 0.9, align: "center" },
              { label: "Actividad", flex: 3.4, align: "left" },
              { label: "Tipo", flex: 1.1, align: "left" },
              { label: "Responsable", flex: 1.6, align: "left" },
              { label: "Estado", flex: 1, align: "center" },
            ]}
            rows={r.agenda.map((d) => [
              d.day ? ddmm(d.day) : `S${d.week}`,
              d.result ? `${d.activity}\nResultado: ${d.result}` : d.activity,
              AGENDA_TIPO[d.tipo],
              d.responsible ?? "—",
              AGENDA_ESTADO[d.status].label,
            ])}
          />
        )}
        <Sub n="5.2">Acuerdos registrados en la bitácora</Sub>
        {r.acuerdos.length === 0 ? (
          <Empty>No se registraron acuerdos este mes.</Empty>
        ) : (
          r.acuerdos.map((a, i) => (
            <Bullet key={i}>
              <Text style={s.bold}>{ddmm(a.date)}</Text> · {a.areaName}: {a.text}
            </Bullet>
          ))
        )}

        {/* 6 */}
        <Section n={6}>Eventos realizados</Section>
        {r.events.length === 0 ? (
          <Empty>No se realizaron eventos este mes.</Empty>
        ) : (
          <>
            <Table
              cols={[
                { label: "Fecha", flex: 1.1, align: "center" },
                { label: "Evento", flex: 3, align: "left" },
                { label: "Área", flex: 1.8, align: "left" },
                { label: "Asistencia", flex: 1.5, align: "center" },
              ]}
              rows={r.events.slice(0, LIMIT).map((e) => [
                dateCell(e.date, e.allDay),
                e.title,
                e.areas,
                e.recorded ? `${e.present} de ${e.recorded} (${pctText(e.present, e.recorded)})` : "Sin registro",
              ])}
            />
            {more(r.events.length)}
          </>
        )}

        {/* 7 */}
        <Section n={7}>Solicitudes entre áreas</Section>
        {r.requests.length === 0 ? (
          <Empty>No se enviaron solicitudes este mes.</Empty>
        ) : (
          <>
            <Table
              cols={[
                { label: "Fecha", flex: 0.8, align: "center" },
                { label: "Solicitud", flex: 2.8, align: "left" },
                { label: "De", flex: 1.3, align: "left" },
                { label: "Para", flex: 1.3, align: "left" },
                { label: "Tipo", flex: 1.1, align: "left" },
                { label: "Estado", flex: 1.1, align: "center" },
              ]}
              rows={r.requests.slice(0, LIMIT).map((q) => [
                dateCell(q.date),
                q.title,
                q.from ?? "—",
                toLabel(q),
                REQUEST_TYPE[q.type as keyof typeof REQUEST_TYPE] ?? q.type,
                REQUEST_STATUS[q.status as keyof typeof REQUEST_STATUS]?.label ?? q.status,
              ])}
            />
            {more(r.requests.length)}
            <Note>Estado actual de cada solicitud enviada durante el mes.</Note>
          </>
        )}

        {/* 8 */}
        <Section n={8}>Comunicados</Section>
        {r.announcements.length === 0 ? (
          <Empty>No se publicaron comunicados este mes.</Empty>
        ) : (
          <Table
            cols={[
              { label: "Fecha", flex: 0.8, align: "center" },
              { label: "Comunicado", flex: 4, align: "left" },
              { label: "Dirigido a", flex: 1.8, align: "left" },
            ]}
            rows={r.announcements.map((a) => [dateCell(a.date), a.title, a.audience])}
          />
        )}

        {/* 9 */}
        <Section n={9}>Lo que viene en {r.next.label}</Section>
        <Sub n="9.1">Eventos programados</Sub>
        {r.upcomingEvents.length === 0 ? (
          <Empty>Todavía no hay eventos programados.</Empty>
        ) : (
          <Table
            cols={[
              { label: "Fecha", flex: 1.1, align: "center" },
              { label: "Evento", flex: 3.4, align: "left" },
              { label: "Área", flex: 2, align: "left" },
            ]}
            rows={r.upcomingEvents.map((e) => [dateCell(e.date, e.allDay), e.title, e.areas])}
          />
        )}
        <Sub n="9.2">Entregas programadas por área</Sub>
        {r.upcomingTasks.length === 0 ? (
          <Empty>No hay tareas pendientes con fecha límite en {r.next.label}.</Empty>
        ) : (
          <Table
            cols={[
              { label: "Área", flex: 3, align: "left" },
              { label: "Entregas pendientes", flex: 1.5, align: "center" },
              { label: "Prioridad alta o urgente", flex: 1.7, align: "center" },
            ]}
            rows={r.upcomingTasks.map((t) => [t.areaName, t.total, t.highPriority])}
          />
        )}
        {r.upcomingKeyTasks.length > 0 && (
          <>
            <Sub n="9.3">Entregas prioritarias</Sub>
            {r.upcomingKeyTasks.map((t, i) => (
              <Bullet key={i}>
                <Text style={s.bold}>{ddmm(t.due)}</Text> · {t.title}
                {t.areaName ? ` (${t.areaName})` : ""}
              </Bullet>
            ))}
          </>
        )}
      </Page>
    </Document>
  );
}
