UPDATE practice
SET opens_on_day = 8
WHERE frequency = 'weekly'
  AND lower(title) = lower('Медитация на качество Силы')
  AND opens_on_day <> 8;
