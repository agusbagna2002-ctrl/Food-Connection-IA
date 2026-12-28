import { after } from "next/server";
import { leerEntorno } from "@/src/config";
import { servicios } from "@/src/servicios";
import { recibir, verificar } from "@/src/webhook";

export const maxDuration = 300;

export const GET = (pedido: Request) => verificar(pedido, leerEntorno());
export const POST = (pedido: Request) => recibir(pedido, leerEntorno(), servicios(), (tarea) => after(tarea));
