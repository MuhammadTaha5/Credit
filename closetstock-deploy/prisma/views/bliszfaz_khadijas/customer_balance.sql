SELECT
  `c`.`id` AS `id`,
  `c`.`name` AS `name`,
  `c`.`phone` AS `phone`,
  `c`.`address` AS `address`,
  `c`.`opening_balance` AS `opening_balance`,
  `c`.`opening_date` AS `opening_date`,
  `c`.`credit_limit` AS `credit_limit`,
  `c`.`default_due_days` AS `default_due_days`,
  `c`.`created_at` AS `created_at`,
  `c`.`opening_balance` + coalesce(
    (
      SELECT
        sum(`ce`.`amount`)
      FROM
        `bliszfaz_khadijas`.`credit_entries` `ce`
      WHERE
        `ce`.`customer_id` = `c`.`id`
    ),
    0
  ) - coalesce(
    (
      SELECT
        sum(`p`.`amount`)
      FROM
        `bliszfaz_khadijas`.`payments` `p`
      WHERE
        `p`.`customer_id` = `c`.`id`
    ),
    0
  ) AS `balance`
FROM
  `bliszfaz_khadijas`.`customers` `c`