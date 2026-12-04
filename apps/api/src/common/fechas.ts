/** Fragmentos SQL para trabajar con la hora de Perú (las fechas se guardan en UTC). */
export const HOY_LIMA_SQL = `(now() AT TIME ZONE 'America/Lima')::date`;
export const aLima = (col: string) => `((${col} AT TIME ZONE 'UTC') AT TIME ZONE 'America/Lima')`;

/** 'AAAA-MM-DD' (hora Lima) -> instante UTC del inicio de ese día en Lima (UTC-5, sin horario de verano). */
export const inicioDiaLima = (ymd: string) => new Date(`${ymd}T05:00:00.000Z`);
export const finDiaLimaExclusivo = (ymd: string) => new Date(inicioDiaLima(ymd).getTime() + 24 * 3600 * 1000);
export const hoyLimaYmd = () => new Date(Date.now() - 5 * 3600 * 1000).toISOString().slice(0, 10);
