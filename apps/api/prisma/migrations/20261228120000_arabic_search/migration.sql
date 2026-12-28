-- By hand, except for the last index: Prisma cannot describe a function or an index on an expression,
-- and it leaves both alone in later migrations.

-- The rule of the search: what counts as the same Arabic text. The search applies it to the stored
-- text and to the words that somebody types, so it is only here. It needs nothing but its input
-- ("immutable"): an index could not keep the results otherwise.
--
-- translate() turns each sign of the first list into the sign at the same place in the second. The
-- signs after the end of the second list are removed. It is slow, so a text of only ASCII signs, one
-- byte each, is left out: an English board searches as fast as before.
CREATE FUNCTION "search_text"("value" TEXT) RETURNS TEXT
    LANGUAGE SQL IMMUTABLE PARALLEL SAFE
    RETURN CASE WHEN octet_length("value") = char_length("value") THEN "value" ELSE translate(
        "value",
        -- Alef with hamza above, with hamza below, with madda, wasla. Alef maqsura, yeh with hamza.
        -- Teh marbuta. Waw with hamza.
        U&'\0623\0625\0622\0671' || U&'\0649\0626' || U&'\0629' || U&'\0624'
        -- Tatweel. The vowel signs, and hamza and madda where they are signs of their own: 064B to
        -- 065F. The small alef above a letter.
        || U&'\0640'
        || U&'\064B\064C\064D\064E\064F\0650\0651\0652\0653\0654\0655'
        || U&'\0656\0657\0658\0659\065A\065B\065C\065D\065E\065F'
        || U&'\0670',
        -- Alef four times, yeh twice, heh, waw.
        U&'\0627\0627\0627\0627' || U&'\064A\064A' || U&'\0647' || U&'\0648'
    ) END;

-- For the search. It replaces the index of the same name on the text as it was written.
DROP INDEX "requests_search_idx";
CREATE INDEX "requests_search_idx" ON "requests"
    USING GIN (search_text("title") gin_trgm_ops, search_text("description") gin_trgm_ops);

-- For the similar requests, which used the old one: they compare the titles as they were written.
-- CreateIndex
CREATE INDEX "requests_similar_idx" ON "requests" USING GIN ("title" gin_trgm_ops);
