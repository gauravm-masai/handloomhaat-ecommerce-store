// Display only: whole numbers the way India writes them, so 2877 reads "2,877" and 125000 reads "1,25,000".

const indian = new Intl.NumberFormat("en-IN");

export const formatCount = (n: number): string => indian.format(n);
