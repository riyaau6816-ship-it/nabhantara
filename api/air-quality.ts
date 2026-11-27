import { handleAirQuality, type ApiRequest, type ApiResponse } from './_lib/nabhantaraApi.ts';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  await handleAirQuality(req, res);
}
