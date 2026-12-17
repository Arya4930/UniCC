import axios, { AxiosInstance } from "axios";
import https from "https";

const agent = new https.Agent({ rejectUnauthorized: false, keepAlive: true, maxSockets: 200, maxFreeSockets: 100, timeout: 60000 });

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