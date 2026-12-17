# J.A.V. Dev Group Bot

Bot de WhatsApp con Baileys + Groq para atencion al cliente de J.A.V. Dev Group.

## Requisitos

- Node.js 20 o superior
- Cuenta de Groq (gratuita): https://console.groq.com
- Un numero de WhatsApp dedicado (no uses tu linea personal ni el WhatsApp comercial principal)

## Instalacion

    cd jav-bot
    npm install
    copy .env.example .env

Entra a https://console.groq.com/keys, crea una API key y pegala en `.env`:

    GROQ_API_KEY=gsk_...

## Prueba 1: chatear con el bot (sin WhatsApp)

    npm run test:ai

Escribe preguntas como "Cuanto cuesta una landing?", "Emiten factura?", "Cual es el precio del dolar?" (debe redirigir al negocio).

## Prueba 2: conectar a WhatsApp

    npm start

Aparecera un QR en la terminal. Abre WhatsApp en el telefono del numero dedicado, ve a Dispositivos vinculados, Vincular dispositivo y escanea el QR.

La sesion se guarda en `auth_info/`. No la borres o tendras que escanear el QR de nuevo.

## Comandos del bot

- /ping responde "pong"
- /reset borra el historial
- /help muestra los comandos

## Notas importantes

- Baileys no es API oficial de Meta. Puede haber baneos si se usa para envios masivos.
- Solo responde a mensajes iniciados por el cliente.
- Ignora grupos (configurable en src/handler.js).
- Limita a 15 mensajes por minuto por usuario.
- Usa un numero dedicado. Si se banea, no pierdes tu WhatsApp comercial.
- Los precios estan en src/ai.js, en el objeto BUSINESS.
- Las reglas de la persona estan en SYSTEM_PROMPT en src/ai.js.