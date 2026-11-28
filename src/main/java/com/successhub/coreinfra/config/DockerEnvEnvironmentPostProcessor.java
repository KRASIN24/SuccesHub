package com.successhub.coreinfra.config;

import org.springframework.boot.EnvironmentPostProcessor;
import org.springframework.boot.SpringApplication;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.core.env.ConfigurableEnvironment;
import org.springframework.core.env.MapPropertySource;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Loads gitignored {@code docker/.env} into the Spring {@link Environment} when
 * the file exists (local DX).
 * <p>
 * Host-run IntelliJ/shell sessions often carry a stale {@code SUCCESSHUB_DB_PASSWORD}
 * that no longer matches Compose Postgres; this source is inserted before
 * {@code systemEnvironment} so file values win for those keys.
 */
@Order(Ordered.HIGHEST_PRECEDENCE)
public class DockerEnvEnvironmentPostProcessor implements EnvironmentPostProcessor {

	static final String PROPERTY_SOURCE_NAME = "dockerDotEnv";

	@Override
	public void postProcessEnvironment(ConfigurableEnvironment environment, SpringApplication application) {
		Path envFile = resolveDockerEnv();
		if (envFile == null) {
			return;
		}
		Map<String, Object> values = parseDotEnv(envFile);
		if (values.isEmpty()) {
			return;
		}
		MapPropertySource source = new MapPropertySource(PROPERTY_SOURCE_NAME, values);
		var sources = environment.getPropertySources();
		if (sources.contains(PROPERTY_SOURCE_NAME)) {
			sources.replace(PROPERTY_SOURCE_NAME, source);
		} else if (sources.contains("systemEnvironment")) {
			sources.addBefore("systemEnvironment", source);
		} else {
			sources.addFirst(source);
		}
	}

	public static Path resolveDockerEnv() {
		Path[] candidates = {
				Path.of("docker/.env"),
				Path.of("").toAbsolutePath().resolve("docker/.env")
		};
		for (Path p : candidates) {
			if (Files.isRegularFile(p)) {
				return p.toAbsolutePath().normalize();
			}
		}
		return null;
	}

	public static Map<String, Object> parseDotEnv(Path envFile) {
		Map<String, Object> values = new LinkedHashMap<>();
		try {
			for (String line : Files.readAllLines(envFile, StandardCharsets.UTF_8)) {
				String t = line.trim();
				if (t.isEmpty() || t.startsWith("#") || !t.contains("=")) {
					continue;
				}
				int i = t.indexOf('=');
				String key = t.substring(0, i).trim();
				String value = t.substring(i + 1).trim();
				if (value.length() >= 2
						&& ((value.startsWith("\"") && value.endsWith("\""))
						|| (value.startsWith("'") && value.endsWith("'")))) {
					value = value.substring(1, value.length() - 1);
				}
				if (!key.isEmpty()) {
					values.put(key, value);
				}
			}
		} catch (IOException ignored) {
			return Map.of();
		}
		return values;
	}
}
