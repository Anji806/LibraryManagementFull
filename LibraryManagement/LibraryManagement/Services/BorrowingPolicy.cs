using LibraryManagement.Models;
using Microsoft.Extensions.Options;

namespace LibraryManagement.Services;

/// <summary>Borrowing rules; override in configuration section "Borrowing".</summary>
public class BorrowingOptions
{
    public const string SectionName = "Borrowing";

    /// <summary>How long a member may keep a book.</summary>
    public int LoanPeriodDays { get; set; } = 2;

    /// <summary>Fine per overdue day, in rupees.</summary>
    public decimal FinePerDay { get; set; } = 5m;

    /// <summary>A loan is "Due Soon" when this many days (or fewer) remain.</summary>
    public int DueSoonDays { get; set; } = 1;

    /// <summary>
    /// IANA zone that defines when a "day" ends (a book returned any time on
    /// the due date is on time).
    /// </summary>
    public string TimeZoneId { get; set; } = "Asia/Kolkata";

    /// <summary>
    /// Go-live date of fines (library time zone, yyyy-MM-dd). Days before it
    /// are never charged, so loans that were already overdue when fines were
    /// introduced do not receive a surprise back-dated fine: they show as
    /// overdue, and the fine only grows from the days after this date.
    /// Leave empty to charge from the due date.
    /// </summary>
    public DateOnly? FinesStartDate { get; set; }

    /// <summary>
    /// How many times one loan may be renewed. Each renewal extends the loan by
    /// <see cref="LoanPeriodDays"/>. 0 switches renewals off.
    /// </summary>
    public int MaxRenewals { get; set; } = 2;

    /// <summary>
    /// Fills in a due date for loans that were made before due dates existed.
    /// Safe to leave on: it only touches loans without a due date.
    /// </summary>
    public bool BackfillDueDates { get; set; } = true;
}

/// <summary>Whether a loan can be renewed right now, and why not.</summary>
public readonly record struct RenewalInfo(
    bool CanRenew,
    string? BlockedReason,
    int RenewalCount,
    int MaxRenewals,
    DateTime? CurrentDueDate,
    DateTime? NextDueDate);

/// <summary>What the rules say about one loan at one moment.</summary>
public readonly record struct BorrowingStatus(
    bool IsOverdue,
    int OverdueDays,
    int? DaysRemaining,
    decimal Fine,
    string DisplayStatus);

/// <summary>
/// The single place that decides due dates, overdue days and fines.
/// All timestamps are stored in UTC; "days" are calendar days in the
/// configured library time zone, so the due date is the end of that day.
/// Money is <see cref="decimal"/> (never floating point).
/// </summary>
public class BorrowingPolicy
{
    private readonly BorrowingOptions _options;
    private readonly TimeZoneInfo _zone;

    public BorrowingPolicy(IOptions<BorrowingOptions> options)
    {
        _options = options.Value;

        if (_options.LoanPeriodDays < 1)
            throw new InvalidOperationException("Borrowing:LoanPeriodDays must be at least 1.");
        if (_options.FinePerDay < 0)
            throw new InvalidOperationException("Borrowing:FinePerDay cannot be negative.");
        if (_options.MaxRenewals < 0)
            throw new InvalidOperationException("Borrowing:MaxRenewals cannot be negative.");

        _zone = ResolveZone(_options.TimeZoneId);
    }

    public decimal FinePerDay => _options.FinePerDay;

    public int LoanPeriodDays => _options.LoanPeriodDays;

    public int MaxRenewals => _options.MaxRenewals;

    /// <summary>End of the due day (borrow day + loan period), as a UTC instant.</summary>
    public DateTime ComputeDueDate(DateTime borrowedUtc)
        => EndOfLocalDay(LocalDate(borrowedUtc).AddDays(_options.LoanPeriodDays));

    /// <summary>
    /// The due date after a renewal: one more loan period, counted from the current due day when the loan is still
    /// running, or from today when it is already overdue (so the new date is always in the future).
    /// </summary>
    public DateTime ComputeRenewedDueDate(DateTime currentDueUtc, DateTime nowUtc)
    {
        var from = LocalDate(currentDueUtc);
        var today = LocalDate(nowUtc);
        if (today.DayNumber > from.DayNumber) from = today;

        return EndOfLocalDay(from.AddDays(_options.LoanPeriodDays));
    }

    private DateTime EndOfLocalDay(DateOnly day)
    {
        var endOfDay = day.ToDateTime(TimeOnly.MaxValue);

        return TimeZoneInfo.ConvertTimeToUtc(
            DateTime.SpecifyKind(endOfDay, DateTimeKind.Unspecified), _zone);
    }

    /// <summary>
    /// Whether a loan can be renewed. <paramref name="otherMembersWaiting"/> is whether another member is on the
    /// waiting list for the book (the library's only form of reservation). Fines never block a renewal and are
    /// never cleared by one.
    /// </summary>
    public RenewalInfo EvaluateRenewal(BorrowTransaction t, bool otherMembersWaiting, DateTime nowUtc)
    {
        var max = _options.MaxRenewals;

        var reason =
            t.ReturnDate.HasValue || t.Status == "Returned"
                ? "This book has already been returned."
            : t.DueDate is null
                ? "This loan has no due date, so it cannot be renewed."
            : max == 0
                ? "Renewals are not allowed."
            : t.RenewalCount >= max
                ? $"All {max} renewal{(max == 1 ? "" : "s")} for this loan have been used."
            : otherMembersWaiting
                ? "Another member is waiting for this book, so it cannot be renewed. Please return it by the due date."
            : null;

        return new RenewalInfo(
            reason is null,
            reason,
            t.RenewalCount,
            max,
            t.DueDate,
            reason is null && t.DueDate is { } due ? ComputeRenewedDueDate(due, nowUtc) : null);
    }

    /// <summary>Whole calendar days after the due day (0 when on time).</summary>
    public int OverdueDays(DateTime dueUtc, DateTime endUtc)
        => Math.Max(0, LocalDate(endUtc).DayNumber - LocalDate(dueUtc).DayNumber);

    /// <summary>
    /// Overdue days that are charged: counted from the due day, but never
    /// before <see cref="BorrowingOptions.FinesStartDate"/>.
    /// </summary>
    public int FineDays(DateTime dueUtc, DateTime endUtc)
    {
        var from = LocalDate(dueUtc).DayNumber;

        if (_options.FinesStartDate is { } start)
        {
            from = Math.Max(from, start.DayNumber);
        }

        return Math.Max(0, LocalDate(endUtc).DayNumber - from);
    }

    public decimal CalculateFine(DateTime dueUtc, DateTime endUtc)
        => FineDays(dueUtc, endUtc) * _options.FinePerDay;

    /// <summary>
    /// Evaluates a loan. A returned loan uses its stored return date and fine;
    /// an active loan is measured against <paramref name="nowUtc"/>. Loans from
    /// before due dates existed (DueDate is null) are never overdue and owe nothing.
    /// </summary>
    public BorrowingStatus Evaluate(BorrowTransaction t, DateTime nowUtc)
    {
        if (t.ReturnDate is { } returned)
        {
            var fine = t.FineAmount;
            var late = t.DueDate is { } due ? OverdueDays(due, returned) : 0;

            return new BorrowingStatus(
                false, late, null, fine,
                fine - t.FinePaid > 0 ? "Fine Pending" : "Returned");
        }

        if (t.DueDate is not { } dueDate)
        {
            return new BorrowingStatus(false, 0, null, 0m, "Borrowed");
        }

        var overdue = OverdueDays(dueDate, nowUtc);

        // CarriedFine is what had already built up when the loan was renewed: renewing moves the due date but
        // never clears a fine.
        if (overdue > 0)
        {
            return new BorrowingStatus(
                true, overdue, null, t.CarriedFine + CalculateFine(dueDate, nowUtc), "Overdue");
        }

        var remaining = LocalDate(dueDate).DayNumber - LocalDate(nowUtc).DayNumber;

        return new BorrowingStatus(
            false, 0, remaining, t.CarriedFine,
            remaining <= _options.DueSoonDays ? "Due Soon" : "Borrowed");
    }

    /// <summary>Fills the calculated (non-stored) fields used by API responses.</summary>
    public void Apply(BorrowTransaction t, DateTime nowUtc)
    {
        var status = Evaluate(t, nowUtc);

        t.IsOverdue = status.IsOverdue;
        t.OverdueDays = status.OverdueDays;
        t.DaysRemaining = status.DaysRemaining;
        t.CurrentFine = status.Fine;
        t.OutstandingFine = Math.Max(0m, status.Fine - t.FinePaid);
        t.DisplayStatus = status.DisplayStatus;

        // Renewal fields, without the waiting list (the repository adds that for loans it lists).
        var renewal = EvaluateRenewal(t, otherMembersWaiting: false, nowUtc);
        t.MaxRenewals = renewal.MaxRenewals;
        t.CanRenew = renewal.CanRenew;
        t.RenewalBlockedReason = renewal.BlockedReason;
        t.NextDueDate = renewal.NextDueDate;
    }

    /// <summary>Calendar date of a UTC instant in the library time zone.</summary>
    public DateOnly ToLocalDate(DateTime utc) => LocalDate(utc);

    /// <summary>Wall-clock time of a UTC instant in the library time zone.</summary>
    public DateTime ToLocalTime(DateTime utc)
        => TimeZoneInfo.ConvertTimeFromUtc(
            utc.Kind == DateTimeKind.Utc ? utc : DateTime.SpecifyKind(utc, DateTimeKind.Utc), _zone);

    private DateOnly LocalDate(DateTime utc)
    {
        var instant = utc.Kind == DateTimeKind.Utc
            ? utc
            : DateTime.SpecifyKind(utc, DateTimeKind.Utc);

        return DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(instant, _zone));
    }

    private static TimeZoneInfo ResolveZone(string id)
    {
        try
        {
            return TimeZoneInfo.FindSystemTimeZoneById(id);
        }
        catch (Exception ex) when (ex is TimeZoneNotFoundException or InvalidTimeZoneException)
        {
            // Slim containers may lack tzdata; India has no daylight saving.
            if (id is "Asia/Kolkata" or "India Standard Time")
            {
                return TimeZoneInfo.CreateCustomTimeZone(
                    "IST", TimeSpan.FromMinutes(330), "IST", "IST");
            }

            throw new InvalidOperationException(
                $"Borrowing:TimeZoneId '{id}' is not a known time zone.", ex);
        }
    }
}
