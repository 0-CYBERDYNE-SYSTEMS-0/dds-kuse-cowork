/**
 * Provider Setup Utility
 * Configure multiple AI providers with API keys
 */

import { saveSettings as saveSettingsApi } from "./tauri-api";
import type { Settings as ApiSettings } from "./tauri-api";

export interface ProviderSetup {
  provider: "zai" | "minimax" | "nvidia";
  apiKey: string;
  model?: string;
  baseUrl?: string;
}

export interface SetupResult {
  success: boolean;
  message: string;
  provider: string;
}

/**
 * Setup multiple providers at once
 * Example:
 *   await setupProviders([
 *     { provider: "zai", apiKey: "your-zai-key", model: "glm-5" },
 *     { provider: "minimax", apiKey: "your-minimax-key", model: "minimax-m2.5" },
 *     { provider: "nvidia", apiKey: "your-nvidia-key", model: "moonshotai/kimi-k2.5" }
 *   ]);
 */
export async function setupProviders(providers: ProviderSetup[]): Promise<SetupResult[]> {
  const results: SetupResult[] = [];

  // Get current settings
  const { getSettings } = await import("./tauri-api");
  const currentSettings = await getSettings();

  // Create new settings object
  const newSettings: ApiSettings = {
    ...currentSettings,
    provider_keys: { ...currentSettings.provider_keys },
  };

  // Process each provider
  for (const setup of providers) {
    try {
      const { provider, apiKey, model, baseUrl } = setup;

      // Store API key in provider_keys
      if (apiKey) {
        newSettings.provider_keys[provider] = apiKey;
      }

      // If this is the first provider or if specified, set as active
      if (providers.indexOf(setup) === 0) {
        newSettings.api_key = apiKey;
        newSettings.model = model || getDefaultModel(provider);
        newSettings.base_url = baseUrl || getDefaultBaseUrl(provider);
      }

      results.push({
        success: true,
        message: `✓ ${provider} configured`,
        provider,
      });
    } catch (error) {
      results.push({
        success: false,
        message: `✗ ${setup.provider} failed: ${error}`,
        provider: setup.provider,
      });
    }
  }

  // Save all settings at once
  try {
    await saveSettingsApi(newSettings);
    console.log("All providers configured and saved");
  } catch (error) {
    console.error("Failed to save settings:", error);
  }

  return results;
}

/**
 * Test a specific provider's connection
 */
export async function testProvider(provider: "zai" | "minimax" | "nvidia"): Promise<{
  provider: string;
  success: boolean;
  message: string;
}> {
  try {
    const { getSettings } = await import("./tauri-api");
    const settings = await getSettings();

    const apiKey = settings.provider_keys[provider];
    if (!apiKey) {
      return {
        provider,
        success: false,
        message: `No API key configured for ${provider}`,
      };
    }

    const baseUrl = getDefaultBaseUrl(provider);
    const model = getDefaultModel(provider);

    // Test with a simple request
    const response = await fetch(`${baseUrl}/chat/completions` || baseUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [{ role: "user", content: "test" }],
        max_tokens: 10,
        temperature: 0.7,
      }),
    });

    if (response.ok) {
      return {
        provider,
        success: true,
        message: `✓ ${provider} connection successful`,
      };
    } else {
      const error = await response.json().catch(() => ({}));
      return {
        provider,
        success: false,
        message: `✗ ${provider} failed: ${error.error?.message || `HTTP ${response.status}`}`,
      };
    }
  } catch (error) {
    return {
      provider,
      success: false,
      message: `✗ ${provider} error: ${error}`,
    };
  }
}

/**
 * Test all configured providers
 */
export async function testAllProviders(): Promise<
  Array<{ provider: string; success: boolean; message: string }>
> {
  const providers: Array<"zai" | "minimax" | "nvidia"> = ["zai", "minimax", "nvidia"];
  const results = [];

  for (const provider of providers) {
    const result = await testProvider(provider);
    results.push(result);
    // Add small delay between tests
    await new Promise((resolve) => setTimeout(resolve, 500));
  }

  return results;
}

/**
 * Get default model for a provider
 */
function getDefaultModel(provider: string): string {
  const defaults: Record<string, string> = {
    zai: "glm-5",
    minimax: "minimax-m2.5",
    nvidia: "moonshotai/kimi-k2.5",
  };
  return defaults[provider] || "gpt-3.5-turbo";
}

/**
 * Get default base URL for a provider
 */
function getDefaultBaseUrl(provider: string): string {
  const defaults: Record<string, string> = {
    zai: "https://api.z.ai/api/coding/paas/v4",
    minimax: "https://api.minimax.chat",
    nvidia: "https://integrate.api.nvidia.com/v1/chat/completions",
  };
  return defaults[provider] || "";
}

/**
 * Get provider info
 */
export function getProviderInfo(provider: string) {
  const info: Record<string, { name: string; authType: string; baseUrl: string }> = {
    zai: {
      name: "Zai (Zhipu)",
      authType: "Bearer Token",
      baseUrl: "https://open.bigmodel.cn/api/paas/v4",
    },
    minimax: {
      name: "Minimax",
      authType: "Bearer Token",
      baseUrl: "https://api.minimax.chat",
    },
    nvidia: {
      name: "NVIDIA AI Foundation",
      authType: "Bearer Token",
      baseUrl: "https://integrate.api.nvidia.com/v1/chat/completions",
    },
  };
  return info[provider];
}
