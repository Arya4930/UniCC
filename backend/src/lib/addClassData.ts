import ClassData, { IClassData } from './models/classData';
import { connectDB } from './clients/mongodb';

export interface IClassStatistics {
    mean: number;
    variance: number;
    sd: number;
    count: number;
}

function getStatistics(data: Pick<IClassData, 'count' | 'mean' | 'm2'>): IClassStatistics {
    const variance = data.count > 0 ? data.m2 / data.count : 0;

    return {
        mean: data.mean,
        variance,
        sd: Math.sqrt(variance),
        count: data.count,
    };
}

export default async function AddClassData(classID: string, userId: string, marks: number) {
    if (!classID.trim()) {
        throw new Error('classID is required.');
    }

    if (!userId.trim()) {
        throw new Error('userId is required.');
    }

    if (!Number.isFinite(marks)) {
        throw new Error('marks must be a finite number.');
    }

    try {
        await connectDB();

        const pipeline = [
            {
                $set: {
                    _alreadyIncluded: {
                        $in: [
                            { $literal: userId },
                            { $ifNull: ['$includesUsers', []] }
                        ]
                    },
                    _oldCount: {
                        $cond: [
                            {
                                $and: [
                                    { $isNumber: '$count' },
                                    { $gte: ['$count', 0] }
                                ]
                            },
                            '$count',
                            { $size: { $ifNull: ['$includesUsers', []] } }
                        ]
                    },
                    _oldMean: {
                        $ifNull: ['$mean', 0]
                    },
                    _oldM2: {
                        $cond: [
                            {
                                $and: [
                                    { $isNumber: '$m2' },
                                    { $gte: ['$m2', 0] }
                                ]
                            },
                            '$m2',
                            {
                                $multiply: [
                                    {
                                        $pow: [
                                            { $ifNull: ['$sd', 0] },
                                            2
                                        ]
                                    },
                                    {
                                        $cond: [
                                            {
                                                $and: [
                                                    { $isNumber: '$count' },
                                                    { $gte: ['$count', 0] }
                                                ]
                                            },
                                            '$count',
                                            { $size: { $ifNull: ['$includesUsers', []] } }
                                        ]
                                    }
                                ]
                            }
                        ]
                    }
                }
            },
            {
                $set: {
                    includesUsers: {
                        $cond: [
                            '$_alreadyIncluded',
                            { $ifNull: ['$includesUsers', []] },
                            {
                                $concatArrays: [
                                    { $ifNull: ['$includesUsers', []] },
                                    [{ $literal: userId }]
                                ]
                            }
                        ]
                    },
                    count: {
                        $cond: [
                            '$_alreadyIncluded',
                            '$_oldCount',
                            { $add: ['$_oldCount', 1] }
                        ]
                    },
                    mean: {
                        $cond: [
                            '$_alreadyIncluded',
                            '$_oldMean',
                            {
                                $let: {
                                    vars: {
                                        delta: {
                                            $subtract: [
                                                { $literal: marks },
                                                '$_oldMean'
                                            ]
                                        },
                                        newCount: {
                                            $add: ['$_oldCount', 1]
                                        }
                                    },
                                    in: {
                                        $add: [
                                            '$_oldMean',
                                            { $divide: ['$$delta', '$$newCount'] }
                                        ]
                                    }
                                }
                            }
                        ]
                    },
                    m2: {
                        $cond: [
                            '$_alreadyIncluded',
                            '$_oldM2',
                            {
                                $let: {
                                    vars: {
                                        delta: {
                                            $subtract: [
                                                { $literal: marks },
                                                '$_oldMean'
                                            ]
                                        },
                                        newCount: {
                                            $add: ['$_oldCount', 1]
                                        }
                                    },
                                    in: {
                                        $let: {
                                            vars: {
                                                newMean: {
                                                    $add: [
                                                        '$_oldMean',
                                                        {
                                                            $divide: [
                                                                '$$delta',
                                                                '$$newCount'
                                                            ]
                                                        }
                                                    ]
                                                }
                                            },
                                            in: {
                                                $add: [
                                                    '$_oldM2',
                                                    {
                                                        $multiply: [
                                                            '$$delta',
                                                            {
                                                                $subtract: [
                                                                    { $literal: marks },
                                                                    '$$newMean'
                                                                ]
                                                            }
                                                        ]
                                                    }
                                                ]
                                            }
                                        }
                                    }
                                }
                            }
                        ]
                    }
                }
            },
            {
                $unset: [
                    '_alreadyIncluded',
                    '_oldCount',
                    '_oldMean',
                    '_oldM2'
                ]
            }
        ];

        const updatedClassData = (await ClassData.findOneAndUpdate(
            { classID },
            pipeline,
            {
                upsert: true,
                returnDocument: 'after',
                updatePipeline: true,
            }
        ).lean().exec()) as Pick<IClassData, "count" | "mean" | "m2"> | null;

        if (!updatedClassData) {
            throw new Error("Failed to update class statistics");
        }

        return getStatistics(updatedClassData);

    } catch (error) {
        throw new Error(
            `Failed to add class data for classID "${classID}": ${error instanceof Error ? error.message : 'Unknown error'
            }`
        );
    }
}

export const fetchClassStatistics = async (
    classID: string
): Promise<IClassStatistics> => {
    if (!classID.trim()) {
        throw new Error('classID is required.');
    }

    try {
        await connectDB();

        const classData = await ClassData.findOne({ classID });

        if (!classData) {
            throw new Error(`No data found for classID "${classID}".`);
        }

        return getStatistics(classData);

    } catch (error) {
        throw new Error(
            `Failed to fetch class statistics for classID "${classID}": ${error instanceof Error ? error.message : 'Unknown error'
            }`
        );
    }
};
