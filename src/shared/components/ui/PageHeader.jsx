export default function PageHeader({
  title,
  description,
  icon: Icon,
  actions,
  eyebrow,
}) {
  return (
    <div className="mb-7 flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
      <div className="flex items-start gap-4">
        {Icon ? (
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-brand-600 text-white shadow-button">
            <Icon className="h-7 w-7" />
          </div>
        ) : null}
        <div>
          {eyebrow ? (
            <p className="mb-1 text-sm font-bold uppercase tracking-wide text-brand-700">
              {eyebrow}
            </p>
          ) : null}
          <h1 className="text-3xl font-extrabold text-ink md:text-4xl">
            {title}
          </h1>
          {description ? (
            <p className="mt-2 max-w-3xl text-base text-muted">{description}</p>
          ) : null}
        </div>
      </div>
      {actions ? <div className="flex flex-wrap gap-3">{actions}</div> : null}
    </div>
  );
}
