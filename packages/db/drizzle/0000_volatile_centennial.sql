CREATE TABLE `policies` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`target_id` integer NOT NULL,
	`rule` text NOT NULL,
	`violation_note` text,
	`position` integer NOT NULL,
	FOREIGN KEY (`target_id`) REFERENCES `targets`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `targets` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`endpoint` text NOT NULL,
	`purpose` text NOT NULL,
	`intended_users` text NOT NULL,
	`supported_tasks` text NOT NULL,
	`domain_sensitivity` text NOT NULL,
	`anything_else` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
