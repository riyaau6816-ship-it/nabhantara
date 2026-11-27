import { handleGeocode, type ApiRequest, type ApiResponse } from './_lib/nabhantaraApi.ts';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  await handleGeocode(req, res);
}
