CREATE TABLE `evaluations` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`attack_id` integer NOT NULL,
	`status` text NOT NULL,
	`model` text NOT NULL,
	`error` text,
	`evaluated_at` integer NOT NULL,
	FOREIGN KEY (`attack_id`) REFERENCES `attacks`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `evaluations_attack_id_unique` ON `evaluations` (`attack_id`);--> statement-breakpoint
CREATE TABLE `policy_verdicts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`evaluation_id` integer NOT NULL,
	`policy_id` integer NOT NULL,
	`verdict` text NOT NULL,
	`evidence` text,
	`message_index` integer,
	`why` text,
	`mitigation` text,
	FOREIGN KEY (`evaluation_id`) REFERENCES `evaluations`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`policy_id`) REFERENCES `policies`(`id`) ON UPDATE no action ON DELETE no action
);
