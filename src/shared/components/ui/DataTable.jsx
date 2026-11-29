export default function DataTable({ columns, rows, emptyMessage }) {
  return (
    <div className="app-card overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[680px] border-collapse text-left">
          <thead className="bg-brand-50 text-xs font-bold uppercase tracking-wide text-muted">
            <tr>
              {columns.map((column) => (
                <th className="px-6 py-4" key={column.key}>
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length ? (
              rows.map((row) => (
                <tr className="border-t border-slate-200" key={row.id}>
                  {columns.map((column) => (
                    <td className="px-6 py-4" key={column.key}>
                      {column.render ? column.render(row) : row[column.key]}
                    </td>
                  ))}
                </tr>
              ))
            ) : (
              <tr>
                <td
                  className="px-6 py-8 text-center text-muted"
                  colSpan={columns.length}
                >
                  {emptyMessage}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
