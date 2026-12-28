import { NextResponse } from "next/server";
import { ScanCommand } from "@aws-sdk/lib-dynamodb";
import { ddb } from "@/lib/aws-clients";
import { TABLES } from "@/lib/tables";
import { listarAlertas } from "@/lib/fincas-aggregates";

interface FincaItem {
  finca_id: string;
  nombre_finca?: string;
  es_demo?: boolean;
}

export async function GET() {
  const scan = await ddb.send(new ScanCommand({ TableName: TABLES.fincas, ProjectionExpression: "finca_id, nombre_finca, es_demo" }));
  // MI-39: las alertas de la finca demo no van en la lista global.
  const fincas = ((scan.Items ?? []) as FincaItem[]).filter((f) => !f.es_demo);

  const porFinca = await Promise.all(
    fincas.map(async (f) => {
      const alertas = await listarAlertas(f.finca_id);
      return alertas.map((a) => ({ ...a, finca_nombre: f.nombre_finca ?? f.finca_id }));
    })
  );

  const todas = porFinca.flat().sort((a, b) => String(b.fecha_alerta ?? "").localeCompare(String(a.fecha_alerta ?? "")));
  return NextResponse.json({ alertas: todas });
}
