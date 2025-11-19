"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const config_1 = require("vitest/config");
exports.default = (0, config_1.defineConfig)({
    test: {
        globals: true,
        environment: 'node',
        setupFiles: ['./vitest.setup.ts'],
        coverage: {
            reporter: ['text', 'lcov'],
            exclude: ['dist/**', 'node_modules/**']
        }
    }
});
//# sourceMappingURL=vitest.config.js.map