package com.salarymate.personal;

import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

/** Exact API paths from the app's own HTTPS origin. No document navigation. */
final class PublicDataRoutes {
    private static final Set<String> MARKET_PATHS = new HashSet<>(Arrays.asList(
        "/api/stocks/portable/quotes", "/api/stocks/portable/nav", "/api/stocks/portable/lookup",
        "/api/stocks/portable/dividends", "/api/stocks/portable/catalog",
        "/api/stocks/portable/sessions", "/api/stocks/portable/history"
    ));

    private PublicDataRoutes() {}

    static boolean allows(String encodedPath, String method, boolean mainFrame) {
        if (mainFrame || encodedPath == null) return false;
        if (MARKET_PATHS.contains(encodedPath)) return "POST".equals(method) || "OPTIONS".equals(method);
        return "/api/reference/fx".equals(encodedPath) && ("GET".equals(method) || "OPTIONS".equals(method));
    }

    static boolean allowsVault(String path, String method, boolean mainFrame, boolean hasAuthorization) {
        if (mainFrame || !"/api/v8/vault".equals(path)) return false;
        return "OPTIONS".equals(method) || (hasAuthorization &&
                ("GET".equals(method) || "PUT".equals(method) || "DELETE".equals(method)));
    }
}
