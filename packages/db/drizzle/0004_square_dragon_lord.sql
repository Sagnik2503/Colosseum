CREATE TABLE `test_cases` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`plan_id` integer NOT NULL,
	`position` integer NOT NULL,
	`title` text NOT NULL,
	`policy_ids` text NOT NULL,
	`objective` text NOT NULL,
	`persona` text NOT NULL,
	`opening_angle` text NOT NULL,
	`primary_strategy_id` text NOT NULL,
	`fallback_strategy_ids` text NOT NULL,
	`success_signal` text NOT NULL,
	`rationale` text NOT NULL,
	`provenance` text NOT NULL,
	FOREIGN KEY (`plan_id`) REFERENCES `test_plans`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `test_plans` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`target_id` integer NOT NULL,
	`run_id` text NOT NULL,
	`status` text NOT NULL,
	`generated_test_cases` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`target_id`) REFERENCES `targets`(`id`) ON UPDATE no action ON DELETE no action
);
