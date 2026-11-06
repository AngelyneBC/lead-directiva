export default function HomePage() {
  return (
    <main className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="max-w-2xl w-full bg-white rounded-2xl shadow-sm border border-slate-200 p-8">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center text-white font-bold text-lg">
            L
          </div>
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">
              LEAD at ULima
            </h1>
            <p className="text-sm text-slate-500">Plataforma interna de directiva</p>
          </div>
        </div>

        <div className="space-y-4 text-slate-700">
          <p>
            El proyecto base está listo. Schema de Drizzle + Neon configurado.
          </p>

          <div className="bg-slate-50 rounded-xl p-4 text-sm">
            <p className="font-medium text-slate-900 mb-2">Próximos pasos:</p>
            <ol className="list-decimal list-inside space-y-1 text-slate-600">
              <li>Configura tu <code className="bg-slate-200 px-1 rounded">DATABASE_URL</code> en <code className="bg-slate-200 px-1 rounded">.env.local</code></li>
              <li>Ejecuta <code className="bg-slate-200 px-1 rounded">npm run db:push</code></li>
              <li>Configura autenticación (Auth.js o Clerk)</li>
              <li>Construye el módulo de Bitácora / Seguimiento</li>
            </ol>
          </div>

          <p className="text-sm text-slate-500">
            Roles disponibles: admin · presidencia · vicepresidencia · chief_of_staff · lider · sublider · miembro
          </p>
        </div>
      </div>
    </main>
  );
}
