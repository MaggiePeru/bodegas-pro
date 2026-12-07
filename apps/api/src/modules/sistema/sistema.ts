import { Controller, Get, Module } from '@nestjs/common';
import { networkInterfaces } from 'os';

/** Adaptadores virtuales que no sirven para conectar una tablet del local. */
const VIRTUAL = /(vethernet|virtualbox|vmware|hyper-v|wsl|docker|vbox|loopback|bluetooth|tailscale|zerotier|hamachi|^veth|^br-|^lo$)/i;

/** Direcciones privadas de red local (Wi-Fi o cable). */
const esPrivada = (ip: string) => /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);

export function direccionesLocales(puerto: number) {
  const lista: { adaptador: string; url: string; prioridad: number }[] = [];
  for (const [nombre, ifaces] of Object.entries(networkInterfaces())) {
    if (VIRTUAL.test(nombre)) continue;
    for (const i of ifaces ?? []) {
      if (i.family !== 'IPv4' || i.internal || !esPrivada(i.address)) continue;
      const prioridad = /wi-?fi|wlan|inal[aá]mbrica|wireless/i.test(nombre) ? 0 : i.address.startsWith('192.168.') ? 1 : 2;
      lista.push({ adaptador: nombre, url: `http://${i.address}:${puerto}`, prioridad });
    }
  }
  return lista.sort((a, b) => a.prioridad - b.prioridad).map(({ adaptador, url }) => ({ adaptador, url }));
}

@Controller('sistema')
export class SistemaController {
  /** Direcciones para abrir el sistema desde un celular o tablet conectado al mismo Wi-Fi. */
  @Get('conexion')
  conexion() {
    const puerto = Number(process.env.PORT ?? 3000);
    return { puerto, direcciones: direccionesLocales(puerto), version: process.env.npm_package_version ?? null };
  }
}

@Module({ controllers: [SistemaController] })
export class SistemaModule {}
