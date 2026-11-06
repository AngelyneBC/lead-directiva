import { Card } from "@/components/ui";

export function NoCycle() {
  return (
    <Card className="border-amber-200 bg-amber-50 p-6 text-amber-900">
      <h2 className="mb-2 text-lg font-semibold">No hay ciclo activo</h2>
      <p className="text-sm">
        Crea un ciclo en la tabla <code>cycles</code> y márcalo con <code>is_current = true</code> (o ejecuta{" "}
        <code>npm run db:seed</code>).
      </p>
    </Card>
  );
}
