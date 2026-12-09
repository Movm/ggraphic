// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useState } from 'react';

import type { FullCanvasConfig } from '../../../configs/types.js';

interface UseLoadedConfigsParams<TConfigId extends string> {
  pages: Array<{ configId: TConfigId }>;
  getConfigForPage: (configId: TConfigId) => Promise<FullCanvasConfig>;
}

/**
 * Lazily loads + caches the full canvas config for every page's configId.
 * Returns the cache Map; consumers read `loadedConfigs.get(page.configId)`.
 */
export function useLoadedConfigs<TConfigId extends string = string>({
  pages,
  getConfigForPage,
}: UseLoadedConfigsParams<TConfigId>): Map<TConfigId, FullCanvasConfig> {
  // The loader is bound to the document's format: a new one (Größe ändern) means every config
  // loaded so far is for the old size. The old ones stay on show until the new ones are in.
  const [loaded, setLoaded] = useState<{
    source: typeof getConfigForPage;
    configs: Map<TConfigId, FullCanvasConfig>;
  }>({ source: getConfigForPage, configs: new Map() });
  const loadedConfigs = loaded.configs;
  const current = loaded.source === getConfigForPage;

  useEffect(() => {
    const loadConfigs = async () => {
      const configIdsToLoad = pages
        .map((p) => p.configId)
        .filter((id) => !current || !loadedConfigs.has(id));

      if (configIdsToLoad.length === 0) return;

      const newConfigs = new Map(current ? loadedConfigs : []);
      await Promise.all(
        configIdsToLoad.map(async (configId) => {
          try {
            const config = await getConfigForPage(configId);
            newConfigs.set(configId, config);
          } catch (err) {
            console.error(`Failed to load config for ${configId}:`, err);
          }
        })
      );
      setLoaded({ source: getConfigForPage, configs: newConfigs });
    };

    void loadConfigs();
  }, [pages, loadedConfigs, current, getConfigForPage]);

  return loadedConfigs;
}
