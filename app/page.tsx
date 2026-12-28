"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TrendChart } from "@/components/TrendChart";
import { useAuth } from "@/lib/auth-context";

interface Finca {
  finca_id: string;
  nombre_finca?: string;
  estado_piloto?: string;
  animales_activos: number;
  alertas_activas: number;
  ultima_actividad: string | null;
  es_demo?: boolean;
}

interface Piloto {
  id: string;
  created_at?: string;
  convertido?: boolean;
}

interface Alarma {
  nombre?: string;
  descripcion?: string;
  estado?: string;
}

function diasDesde(fechaIso: string | null): number | null {
  if (!fechaIso) return null;
  const dias = (Date.now() - new Date(fechaIso).getTime()) / (1000 * 60 * 60 * 24);
  return Math.floor(dias);
}

function KpiSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="h-24 rounded-2xl skeleton" style={{ animationDelay: `${i * 80}ms` }} />
      ))}
    </div>
  );
}

export default function DashboardPage() {
  const { esAdmin } = useAuth();
  const [fincas, setFincas] = useState<Finca[] | null>(null);
  const [pilotos, setPilotos] = useState<Piloto[] | null>(null);
  const [salud, setSalud] = useState<{ alarmas: Alarma[]; en_alarma: number } | null>(null);
  const [trend, setTrend] = useState<{ fecha: string; cantidad: number }[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      fetch("/api/fincas").then((r) => r.json()),
      fetch("/api/pilotos").then((r) => r.json()),
    ])
      .then(([fincasData, pilotosData]) => {
        setFincas(fincasData.fincas ?? []);
        setPilotos(pilotosData.pilotos ?? []);
      })
      .catch(() => setError("No se pudo cargar el resumen"));

    // Aparte y sin bloquear el resto del dashboard -- si CloudWatch falla
    // o el perfil de AWS no tiene el permiso todavía, el resto del panel
    // sigue funcionando igual.
    fetch("/api/system-health")
      .then((r) => r.json())
      .then((data) => setSalud(data))
      .catch(() => setSalud(null));

    fetch("/api/eventos-trend")
      .then((r) => r.json())
      .then((data) => setTrend(data.dias ?? []))
      .catch(() => setTrend(null));
  }, []);

  const header = (
    <div className="flex items-start justify-between animate-fade-in-up">
      <div>
        <h1 className="text-3xl font-bold tracking-tight" style={{ color: "#1F2937", letterSpacing: "-0.025em" }}>
          Resumen
        </h1>
        <p className="mt-1.5 text-[15px]" style={{ color: "#6D7B77" }}>
          Estado general de todas las fincas del piloto.
        </p>
      </div>
      {esAdmin && (
        <Link href="/fincas/nueva">
          <Button size="sm">+ Nueva finca</Button>
        </Link>
      )}
    </div>
  );

  if (error) {
    return (
      <div className="space-y-6">
        {header}
        <p className="text-sm font-medium text-rose-600">{error}</p>
      </div>
    );
  }

  if (!fincas || !pilotos) {
    return (
      <div className="space-y-6">
        {header}
        <KpiSkeleton />
      </div>
    );
  }

  // MI-39: la finca demo no cuenta en las métricas.
  const reales = fincas.filter((f) => !f.es_demo);
  const totalAnimales = reales.reduce((acc, f) => acc + f.animales_activos, 0);
  const totalAlertas = reales.reduce((acc, f) => acc + f.alertas_activas, 0);
  const fincasEnSilencio = reales.filter((f) => {
    const dias = diasDesde(f.ultima_actividad);
    return dias === null || dias > 7;
  });

  const kpis = [
    { label: "Fincas activas", value: reales.length },
    { label: "Animales registrados", value: totalAnimales },
    { label: "Alertas activas", value: totalAlertas },
    { label: "Postulaciones sin convertir", value: pilotos.filter((p) => !p.convertido).length },
  ];

  return (
    <div className="space-y-6">
      {header}

      <div className="stagger grid grid-cols-2 gap-4 lg:grid-cols-4">
        {kpis.map((kpi) => (
          <Card key={kpi.label} className="animate-fade-in-up p-5">
            <p className="text-3xl font-bold" style={{ color: "#0B4C4A" }}>{kpi.value}</p>
            <p className="mt-1 text-xs font-semibold uppercase tracking-wide" style={{ color: "#9AA7A3" }}>
              {kpi.label}
            </p>
          </Card>
        ))}
      </div>

      {fincasEnSilencio.length > 0 && (
        <Card
          className="animate-fade-in-up p-5"
          style={{ backgroundColor: "#fffbeb", borderColor: "#fde68a" }}
        >
          <p className="text-sm font-semibold" style={{ color: "#92400e" }}>
            {fincasEnSilencio.length} finca{fincasEnSilencio.length === 1 ? "" : "s"} sin actividad hace más de 7 días
          </p>
          <ul className="mt-2 flex flex-col gap-1">
            {fincasEnSilencio.map((f) => (
              <li key={f.finca_id} className="text-sm" style={{ color: "#92400e" }}>
                <Link href="/fincas" className="underline">
                  {f.nombre_finca ?? f.finca_id}
                </Link>
                {" — "}
                {f.ultima_actividad ? `última actividad hace ${diasDesde(f.ultima_actividad)} días` : "sin eventos registrados"}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {salud && (
        <Card className="animate-fade-in-up p-5">
          <div className="flex items-center gap-2">
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: salud.en_alarma > 0 ? "#e11d48" : "#53B04B" }}
            />
            <p className="text-sm font-semibold" style={{ color: "#1F2937" }}>
              {salud.en_alarma > 0
                ? `${salud.en_alarma} alarma${salud.en_alarma === 1 ? "" : "s"} de infraestructura activa${salud.en_alarma === 1 ? "" : "s"}`
                : "Toda la infraestructura operando con normalidad"}
            </p>
          </div>
          {salud.en_alarma > 0 && (
            <ul className="mt-3 flex flex-col gap-1">
              {salud.alarmas
                .filter((a) => a.estado === "ALARM")
                .map((a) => (
                  <li key={a.nombre} className="text-sm" style={{ color: "#6D7B77" }}>
                    <span className="font-mono text-xs">{a.nombre}</span> — {a.descripcion}
                  </li>
                ))}
            </ul>
          )}
        </Card>
      )}

      {trend && (
        <Card className="animate-fade-in-up">
          <CardHeader><CardTitle className="text-base">Eventos registrados por día — todas las fincas (30 días)</CardTitle></CardHeader>
          <CardContent>
            <TrendChart data={trend} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
