"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getVTOPConnectionStats = getVTOPConnectionStats;
exports.default = VTOPClient;
const axios_1 = __importDefault(require("axios"));
const https_1 = __importDefault(require("https"));
const agent = new https_1.default.Agent({ rejectUnauthorized: false, keepAlive: true, maxSockets: 200, maxFreeSockets: 100, timeout: 60000 });
function getVTOPConnectionStats() {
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
const ChennaiClient = axios_1.default.create({
    baseURL: "https://vtopcc.vit.ac.in",
    headers: {
        "User-Agent": "Mozilla/5.0 ...",
        Accept: "text/html,application/xhtml+xml",
    },
    httpsAgent: agent,
    withCredentials: true,
    timeout: 90000,
});
function VTOPClient() {
    return ChennaiClient;
}
//# sourceMappingURL=VTOPClient.js.map