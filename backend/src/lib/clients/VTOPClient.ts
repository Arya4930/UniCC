import axios, { AxiosInstance } from "axios";
import https from "https";

const agent = new https.Agent({ rejectUnauthorized: false, keepAlive: true, maxSockets: 200, maxFreeSockets: 100, timeout: 60000 });

export function getVTOPConnectionStats() {
    const active = Object.values(agent.sockets)
        .reduce((total, sockets) => total + (sockets?.length ?? 0), 0);

    const queued = Object.values(agent.requests)
        .reduce((total, requests) => total + (requests?.length ?? 0), 0);

    const free = Object.values(agent.freeSockets)
        .reduce((total, sockets) => total + (sockets?.length ?? 0), 0);

    return {
        active,
        queued,
        free,
        maxSockets: agent.maxSockets,
    };
}

const ChennaiClient: AxiosInstance = axios.create({
  baseURL: "https://vtopcc.vit.ac.in",
  headers: {
    "User-Agent": "Mozilla/5.0 ...",
    Accept: "text/html,application/xhtml+xml",
  },
  httpsAgent: agent,
  withCredentials: true,
  timeout: 90000,
});

export default function VTOPClient(): AxiosInstance {
  return ChennaiClient;
}