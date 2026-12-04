// Permite serializar BigInt (ids de kardex/auditoría) a JSON como texto.
(BigInt.prototype as unknown as { toJSON: () => string }).toJSON = function (this: bigint) {
  return this.toString();
};
